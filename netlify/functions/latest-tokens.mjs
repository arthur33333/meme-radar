
```javascript
export const handler = async () => {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "public, max-age=30"
  };

  const json = (data, statusCode = 200) => ({
    statusCode,
    headers,
    body: JSON.stringify(data)
  });

  try {
    // 1. Retrieve the latest token profiles from DexScreener.
    const response = await fetch(
      "https://api.dexscreener.com/token-profiles/latest/v1"
    );

    if (!response.ok) {
      return json({
        error: "DexScreener could not provide the latest token profiles.",
        upstreamStatus: response.status
      }, 502);
    }

    const profiles = await response.json();

    if (!Array.isArray(profiles)) {
      return json({
        error: "Unexpected response from DexScreener."
      }, 502);
    }

    // 2. Keep Solana profiles with a valid token address.
    const seen = new Set();

    const solanaProfiles = profiles.filter((profile) => {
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
    }).slice(0, 12);

    // 3. Fetch market pairs for each token.
    const results = await Promise.all(
      solanaProfiles.map(async (profile) => {
        try {
          const pairResponse = await fetch(
            "https://api.dexscreener.com/token-pairs/v1/solana/" +
            encodeURIComponent(profile.tokenAddress)
          );

          if (!pairResponse.ok) return null;

          const pairs = await pairResponse.json();

          if (!Array.isArray(pairs)) return null;

          // Choose the pair with the greatest reported USD liquidity.
          const pair = pairs
            .filter((item) => item.chainId === "solana")
            .sort(
              (a, b) =>
                Number(b.liquidity?.usd || 0) -
                Number(a.liquidity?.usd || 0)
            )[0];

          if (!pair) return null;

          return {
            ...pair,
            baseToken: {
              ...pair.baseToken,
              address:
                pair.baseToken?.address || profile.tokenAddress
            },
            pairCreatedAt: pair.pairCreatedAt || null
          };
        } catch {
          // A failed token lookup should not break the entire feed.
          return null;
        }
      })
    );

    // 4. Return the pairs in the format expected by the feed cards.
    const tokens = results
      .filter(Boolean)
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
      details: error.message
    }, 500);
  }
};
```
