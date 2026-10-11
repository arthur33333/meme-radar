export async function handler(event, context) {
  try {
    const address = event.queryStringParameters?.address || "";

    if (!address || address.length < 32 || address.length > 50) {
      return {
        statusCode: 400,
        body: JSON.stringify({ error: "Please provide a valid Solana token address." })
      };
    }

    const apiUrl = "https://api.dexscreener.com/token-pairs/v1/solana/" + encodeURIComponent(address);
    const response = await fetch(apiUrl);

    if (!response.ok) {
      return {
        statusCode: 502,
        body: JSON.stringify({ error: "The market data provider could not find this token." })
      };
    }

    const pairs = await response.json();

    if (!Array.isArray(pairs) || pairs.length === 0) {
      return {
        statusCode: 404,
        body: JSON.stringify({ error: "No market pair was found for this token." })
      };
    }

    const pair = pairs
      .filter((item) => item.chainId === "solana")
      .sort((a, b) => Number(b.liquidity?.usd || 0) - Number(a.liquidity?.usd || 0))[0];

    if (!pair) {
      return {
        statusCode: 404,
        body: JSON.stringify({ error: "No Solana market pair was found." })
      };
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

    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ token, source: "DexScreener" })
    };
  } catch (error) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: "An unexpected error occurred while analyzing the token." })
    };
  }
}
