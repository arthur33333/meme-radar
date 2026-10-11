```javascript
export default async (request) => {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  };

  const json = (data, status = 200) =>
    new Response(JSON.stringify(data), { status, headers });

  if (request.method !== "GET") {
    return json({ error: "Méthode non autorisée." }, 405);
  }

  const url = new URL(request.url);
  const address = (url.searchParams.get("address") || "").trim();

  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) {
    return json({ error: "Adresse Solana invalide." }, 400);
  }

  try {
    const response = await fetch(
      `https://api.dexscreener.com/token-pairs/v1/solana/${encodeURIComponent(address)}`
    );

    if (!response.ok) {
      return json({
        error: "Impossible de récupérer les données DexScreener.",
        status: response.status
      }, 502);
    }

    const pairs = await response.json();

    if (!Array.isArray(pairs) || pairs.length === 0) {
      return json({
        error: "Aucune paire trouvée pour ce token.",
        address
      }, 404);
    }

    pairs.sort(
      (a, b) =>
        Number(b.liquidity?.usd || 0) -
        Number(a.liquidity?.usd || 0)
    );

    const pair = pairs[0];

    return json({
      success: true,
      address,
      name: pair.baseToken?.name || "Unknown",
      symbol: pair.baseToken?.symbol || "UNKNOWN",
      priceUsd: Number(pair.priceUsd || 0),
      liquidity: Number(pair.liquidity?.usd || 0),
      volume24h: Number(pair.volume?.h24 || 0),
      change24h: Number(pair.priceChange?.h24 || 0),
      buys24h: Number(pair.txns?.h24?.buys || 0),
      sells24h: Number(pair.txns?.h24?.sells || 0),
      marketCap: Number(pair.marketCap || pair.fdv || 0),
      pairAddress: pair.pairAddress || null,
      dexId: pair.dexId || null,
      url: pair.url || null,
      source: "DexScreener",
      updatedAt: new Date().toISOString()
    });
  } catch (error) {
    return json({
      error: "Erreur pendant l'analyse du token.",
      details: error.message
    }, 502);
  }
};
```
