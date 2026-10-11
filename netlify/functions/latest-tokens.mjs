```javascript
export const handler = async () => {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "public, max-age=20"
  };

  const json = (data, statusCode = 200) => ({
    statusCode,
    headers,
    body: JSON.stringify(data)
  });

  const getJson = async (url) => {
    const response = await fetch(url, {
      headers: { "Accept": "application/json" }
    });

    if (!response.ok) {
      throw new Error(`DexScreener HTTP ${response.status}: ${url}`);
    }

    return response.json();
  };

  try {
    // Try the latest token profiles first.
    let profiles = [];
    let discoveryErrors = [];

    const discoveryUrls = [
      "https://api.dexscreener.com/token-profiles/latest/v1",
      "https://api.dexscreener.com/token-boosts/latest/v1"
    ];

    for (const url of discoveryUrls) {
      try {
        const data = await getJson(url);

        if (Array.isArray(data)) {
          profiles = data;
          if (profiles.length > 0) break;
        }
      } catch (error) {
        discoveryErrors.push(error.message);
      }
    }

    if (profiles.length === 0) {
      return json({
        error: "DexScreener did not return any token profiles.",
        details: discoveryErrors
      }, 502);
    }

    // Keep unique Solana token addresses.
    const seen = new Set();

    const addresses = profiles
      .filter((profile) => {
        const address = profile.tokenAddress || "";

        if (
          profile.chainId !== "solana" ||
          !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address) ||
          seen.has(address)
        ) {
          return false;
        }

        seen.add(address);
        return true;
      })
      .slice(0, 30)
      .map((profile) => profile.tokenAddress);

    if (addresses.length === 0) {
      return json({
        tokens: [],
        count: 0,
        source: "DexScreener",
        message: "No Solana token addresses were returned."
      });
    }

    // Fetch market data for up to 30 tokens in one request.
    const url =
      "https://api.dexscreener.com/tokens/v1/solana/" +
      addresses.map(encodeURIComponent).join(",");

    const pairs = await getJson(url);

    if (!Array.isArray(pairs)) {
      return json({
        error: "Unexpected market-data response from DexScreener."
      }, 502);
    }

    // Choose the highest-liquidity pair for each token.
    const bestPairs = new Map();

    for (const pair of pairs) {
      if (pair.chainId !== "solana" || !pair.baseToken?.address) {
        continue;
      }

      const address = pair.baseToken.address;
      const previous = bestPairs.get(address);

      if (
        !previous ||
        Number(pair.liquidity?.usd || 0) >
          Number(previous.liquidity?.usd || 0)
      ) {
        bestPairs.set(address, pair);
      }
    }

    const tokens = Array.from(bestPairs.values())
      .sort(
        (a, b) =>
          Number(b.pairCreatedAt || 0) -
          Number(a.pairCreatedAt || 0)
      );

    return json({
      tokens,
      count: tokens.length,
      source: "DexScreener"
    });
  } catch (error) {
    return json({
      error: "Unable to load the latest Solana tokens.",
      details: error.message || "Unknown error"
    }, 502);
  }
};
```
