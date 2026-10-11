```javascript
export default async (request) => {
  try {
    const url = new URL(request.url);
    const address = (url.searchParams.get("address") || "").trim();

    if (!address || address.length < 32 || address.length > 50) {
      return json(
        { error: "Please provide a valid Solana token address." },
        400
      );
    }

    if (!/^[1-9A-HJ-NP-Za-km-z]+$/.test(address)) {
      return json(
        { error: "The address contains invalid characters." },
        400
      );
    }

    const apiUrl =
      "https://api.dexscreener.com/token-pairs/v1/solana/" +
      encodeURIComponent(address);

    const response = await fetch(apiUrl);

    if (!response.ok) {
      return json(
        { error: "The market data provider could not find this token." },
        502
      );
    }

    const pairs = await response.json();

    if (!Array.isArray(pairs) || pairs.length === 0) {
      return json(
        { error: "No market pair was found for this token." },
        404
      );
    }

    const pair = pairs
      .filter((item) => item.chainId === "solana")
      .sort(
        (a, b) =>
          Number(b.liquidity?.usd || 0) -
          Number(a.liquidity?.usd || 0)
      )[0];

    if (!pair) {
      return json(
        { error: "No Solana market pair was found." },
        404
      );
    }

    const token = {
      address: pair.baseToken?.address || address,
      name: pair.baseToken?.name || "Unknown token",
      symbol: pair.baseToken?.symbol || "UNKNOWN",
      priceUsd: Number(pair.priceUsd || 0),
      liquidity: Number(pair.liquidity?.usd || 0),
      volume24h: Number(pair.volume?.h24 || 0),
      change24h: Number(pair.priceChange?.h24 || 0),
      buys24h: Number(pair.txns?.h24?.buys || 0),
      sells24h: Number(pair.txns?.h24?.sells || 0),
      pairAddress: pair.pairAddress || null,
      pairCreatedAt: pair.pairCreatedAt || null,
      dexId: pair.dexId || null
    };

    return json({ token, source: "DexScreener" });
  } catch (error) {
    return json(
      { error: "An unexpected error occurred while analyzing the token." },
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
