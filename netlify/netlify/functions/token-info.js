exports.handler = async function(event, context) {
  try {
    const response = await fetch(
      "https://api.dexscreener.com/token-profiles/latest/v1"
    );

    if (!response.ok) {
      return send({ error: "DexScreener returned HTTP " + response.status }, 502);
    }

    const profiles = await response.json();

    if (!Array.isArray(profiles)) {
      return send({ error: "Unexpected response from DexScreener" }, 502);
    }

    const addresses = [
      ...new Set(
        profiles
          .filter((item) => item.chainId === "solana" && item.tokenAddress)
          .map((item) => item.tokenAddress)
      )
    ].slice(0, 10);

    if (addresses.length === 0) {
      return send({ tokens: [], message: "No Solana token profiles found." });
    }

    const results = await Promise.all(
      addresses.map(async (address) => {
        try {
          const url =
            "https://api.dexscreener.com/token-pairs/v1/solana/" +
            encodeURIComponent(address);

          const res = await fetch(url);
          if (!res.ok) return null;

          const pairs = await res.json();
          if (!Array.isArray(pairs)) return null;

          const pair = pairs
            .filter((p) => p.chainId === "solana")
            .sort(
              (a, b) =>
                Number(b.liquidity?.usd || 0) -
                Number(a.liquidity?.usd || 0)
            )[0];

          if (!pair) return null;

          return {
            address: pair.baseToken?.address || address,
            name: pair.baseToken?.name || "Unknown token",
            symbol: pair.baseToken?.symbol || "UNKNOWN",
            priceUsd: Number(pair.priceUsd || 0),
            liquidity: Number(pair.liquidity?.usd || 0),
            volume24h: Number(pair.volume?.h24 || 0),
            change24h: Number(pair.priceChange?.h24 || 0),
            buys24h: Number(pair.txns?.h24?.buys || 0),
            sells24h: Number(pair.txns?.h24?.sells || 0)
          };
        } catch {
          return null;
        }
      })
    );

    const tokens = results.filter(Boolean);
    tokens.sort((a, b) => b.volume24h - a.volume24h);

    return send({
      tokens,
      count: tokens.length,
      source: "DexScreener",
      updatedAt: new Date().toISOString()
    });
  } catch (error) {
    return send({
      error: "Could not load token data.",
      details: String(error?.message || error)
    }, 500);
  }
};

function send(data, status = 200) {
  return {
    statusCode: status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=30"
    },
    body: JSON.stringify(data)
  };
}

