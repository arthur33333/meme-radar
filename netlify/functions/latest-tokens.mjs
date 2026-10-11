```javascript
export default async (request) => {
  try {
    const profilesResponse = await fetch(
      "https://api.dexscreener.com/token-profiles/latest/v1"
    );

    if (!profilesResponse.ok) {
      return json({ error: "The market data provider is unavailable." }, 502);
    }

    const profiles = await profilesResponse.json();

    const addresses = [
      ...new Set(
        (Array.isArray(profiles) ? profiles : [])
          .filter((item) => item.chainId === "solana" && item.tokenAddress)
          .map((item) => item.tokenAddress)
      )
    ].slice(0, 30);

    if (addresses.length === 0) {
      return json({ tokens: [], message: "No Solana tokens found." });
    }

    const marketResponse = await fetch(
      "https://api.dexscreener.com/tokens/v1/solana/" +
      addresses.map(encodeURIComponent).join(",")
    );

    if (!marketResponse.ok) {
      return json({ error: "Could not retrieve token market data." }, 502);
    }

    const pairs = await marketResponse.json();
    const bestPairs = new Map();

    for (const pair of Array.isArray(pairs) ? pairs : []) {
      if (pair.chainId !== "solana" || !pair.baseToken?.address) continue;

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

    const tokens = [...bestPairs.values()].map((pair) => ({
      address: pair.baseToken.address,
      name: pair.baseToken.name || "Unknown token",
      symbol: pair.baseToken.symbol || "UNKNOWN",
      priceUsd: Number(pair.priceUsd || 0),
      liquidity: Number(pair.liquidity?.usd || 0),
      volume24h: Number(pair.volume?.h24 || 0),
      change24h: Number(pair.priceChange?.h24 || 0),
      buys24h: Number(pair.txns?.h24?.buys || 0),
      sells24h: Number(pair.txns?.h24?.sells || 0),
      pairCreatedAt: pair.pairCreatedAt || null,
      pairAddress: pair.pairAddress || null
    }));

    tokens.sort((a, b) => b.volume24h - a.volume24h);

    return json({
      tokens,
      count: tokens.length,
      source: "DexScreener",
      updatedAt: new Date().toISOString()
    });
  } catch (error) {
    return json(
      { error: "Unexpected error while loading tokens." },
      500
    );
  }
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=30"
    }
  });
}
```
