
export const handler = async () => {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  };

  const json = (data, statusCode = 200) => ({
    statusCode,
    headers,
    body: JSON.stringify(data)
  });

  const isSolanaAddress = (value) =>
    typeof value === "string" &&
    /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value);

  const getJson = async (url) => {
    const response = await fetch(url, {
      headers: { Accept: "application/json" }
    });

    if (!response.ok) {
      throw new Error(
        `DexScreener HTTP ${response.status}`
      );
    }

    return response.json();
  };

  try {
    const sources = [
      {
        name: "profiles",
        url: "https://api.dexscreener.com/token-profiles/latest/v1"
      },
      {
        name: "boosts",
        url: "https://api.dexscreener.com/token-boosts/latest/v1"
      },
      {
        name: "community",
        url: "https://api.dexscreener.com/community-takeovers/latest/v1"
      }
    ];

    const addresses = new Map();
    const errors = [];

    // Une source en panne ne bloque plus les autres.
    const results = await Promise.all(
      sources.map(async (source) => {
        try {
          const data = await getJson(source.url);
          return {
            name: source.name,
            data: Array.isArray(data) ? data : [],
            error: null
          };
        } catch (error) {
          return {
            name: source.name,
            data: [],
            error: error.message || "Source unavailable"
          };
        }
      })
    );

    for (const result of results) {
      if (result.error) {
        errors.push({
          source: result.name,
          error: result.error
        });
      }

      for (const item of result.data) {
        const address = item?.tokenAddress;

        if (
          item?.chainId === "solana" &&
          isSolanaAddress(address) &&
          !addresses.has(address)
        ) {
          addresses.set(address, {
            address,
            source: result.name
          });
        }
      }
    }

    const tokenAddresses = [...addresses.keys()].slice(0, 30);

    if (tokenAddresses.length === 0) {
      return json({
        tokens: [],
        count: 0,
        source: "DexScreener",
        message: "No Solana tokens found in discovery sources.",
        errors
      });
    }

    const marketUrl =
      "https://api.dexscreener.com/tokens/v1/solana/" +
      tokenAddresses.join(",");

    const pairs = await getJson(marketUrl);

    if (!Array.isArray(pairs)) {
      return json({
        error: "Unexpected market-data response from DexScreener.",
        errors
      }, 502);
    }

    // Choisir la meilleure paire disponible pour chaque token.
    const bestPairs = new Map();

    for (const pair of pairs) {
      if (
        pair?.chainId !== "solana" ||
        !pair?.baseToken?.address ||
        !isSolanaAddress(pair.baseToken.address)
      ) {
        continue;
      }

      const address = pair.baseToken.address;
      const previous = bestPairs.get(address);

      const liquidity = Number(pair.liquidity?.usd || 0);
      const previousLiquidity = previous
        ? Number(previous.liquidity?.usd || 0)
        : -1;

      if (!previous || liquidity > previousLiquidity) {
        bestPairs.set(address, pair);
      }
    }

    const tokens = [...bestPairs.values()].sort(
      (a, b) =>
        Number(b.pairCreatedAt || 0) -
        Number(a.pairCreatedAt || 0)
    );

    return json({
      tokens,
      count: tokens.length,
      source: "DexScreener",
      discoverySources: results.map((r) => ({
        name: r.name,
        count: r.data.length,
        error: r.error
      })),
      errors
    });
  } catch (error) {
    return json({
      error: "Unable to load the latest Solana tokens.",
      details: error.message || "Unknown error"
    }, 502);
  }
};
