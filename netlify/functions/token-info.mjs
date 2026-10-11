```javascript
exports.handler = async function (event) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "public, max-age=30"
  };

  function json(data, statusCode = 200) {
    return {
      statusCode,
      headers,
      body: JSON.stringify(data)
    };
  }

  try {
    if (event.httpMethod !== "GET") {
      return json({ error: "Méthode non autorisée." }, 405);
    }

    const address = (
      event.queryStringParameters?.address || ""
    ).trim();

    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) {
      return json({ error: "Adresse Solana invalide." }, 400);
    }

    const apiUrl =
      "https://api.dexscreener.com/token-pairs/v1/solana/" +
      encodeURIComponent(address);

    const response = await fetch(apiUrl);

    if (!response.ok) {
      return json({
        error: "Impossible de récupérer les données de DexScreener."
      }, 502);
    }

    const pairs = await response.json();

    if (!Array.isArray(pairs) || pairs.length === 0) {
      return json({ error: "Aucune paire trouvée pour ce token." }, 404);
    }

    const pair = pairs
      .filter((item) => item.chainId === "solana")
      .sort(
        (a, b) =>
          Number(b.liquidity?.usd || 0) -
          Number(a.liquidity?.usd || 0)
      )[0];

    if (!pair) {
      return json({ error: "Aucune paire Solana trouvée." }, 404);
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
    return json({
      error: "Erreur inattendue lors de l'analyse du token.",
      details: error.message
    }, 500);
  }
};
```
