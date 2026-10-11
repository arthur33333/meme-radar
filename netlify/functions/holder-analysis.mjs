const HELIUS_RPC = "https://mainnet.helius-rpc.com/?api-key=";

exports.handler = async (event) => {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  };

  const json = (data, status = 200) => ({
    statusCode: status,
    headers,
    body: JSON.stringify(data)
  });

  if (event.httpMethod && event.httpMethod !== "GET") {
    return json({ error: "Méthode non autorisée." }, 405);
  }

  const apiKey = process.env.HELIUS_API_KEY;

  if (!apiKey) {
    return json({
      error: "La variable HELIUS_API_KEY est absente de Netlify."
    }, 500);
  }

  // Récupération des query params compatible Netlify (event.queryStringParameters)
  const address = (event.queryStringParameters?.address || "").trim();

  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) {
    return json({
      error: "Adresse Solana invalide. Vérifie l'adresse du token."
    }, 400);
  }

  async function rpc(method, params) {
    const response = await fetch(HELIUS_RPC + encodeURIComponent(apiKey), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: method,
        method,
        params
      })
    });

    if (!response.ok) {
      throw new Error(`Helius a répondu avec le statut ${response.status}.`);
    }

    const data = await response.json();

    if (data.error) {
      throw new Error(data.error.message || "Erreur RPC Helius.");
    }

    return data.result;
  }

  try {
    const [supplyResult, largestResult, accountResult] =
      await Promise.all([
        rpc("getTokenSupply", [
          address,
          { commitment: "confirmed" }
        ]),
        rpc("getTokenLargestAccounts", [
          address,
          { commitment: "confirmed" }
        ]),
        rpc("getAccountInfo", [
          address,
          {
            commitment: "confirmed",
            encoding: "jsonParsed"
          }
        ])
      ]);

    if (!supplyResult?.value || !largestResult?.value) {
      return json({
        error: "Les données du token sont indisponibles."
      }, 404);
    }

    const supply = supplyResult.value;
    const totalRaw = BigInt(supply.amount || "0");
    const decimals = Number(supply.decimals || 0);

    const accounts = (largestResult.value || []).map((item) => {
      const rawAmount = BigInt(item.amount || "0");

      const percentOfSupply = totalRaw > 0n
        ? Number((rawAmount * 1000000n) / totalRaw) / 10000
        : 0;

      return {
        address: item.address,
        amount: item.uiAmountString ?? String(item.uiAmount ?? 0),
        percentOfSupply
      };
    });

    const top20Raw = (largestResult.value || []).reduce(
      (sum, item) => sum + BigInt(item.amount || "0"),
      0n
    );

    const top20Percent = totalRaw > 0n
      ? Number((top20Raw * 1000000n) / totalRaw) / 10000
      : 0;

    const mintInfo =
      accountResult?.value?.data?.parsed?.info || null;

    return json({
      success: true,
      address,
      source: "Helius / Solana RPC",
      updatedAt: new Date().toISOString(),
      supply: {
        total: supply.uiAmountString,
        decimals
      },
      authorities: {
        mintAuthority: mintInfo?.mintAuthority ?? null,
        freezeAuthority: mintInfo?.freezeAuthority ?? null,
        status:
          mintInfo === null
            ? "Informations d'autorité non disponibles"
            : "Informations récupérées"
      },
      largestTokenAccounts: accounts,
      top20AccountsPercentOfSupply: top20Percent,
      warnings: [
        "Les 20 plus grands comptes ne correspondent pas nécessairement à 20 détenteurs différents.",
        "Des pools de liquidité et des comptes techniques peuvent figurer dans cette liste.",
        "Le pourcentage cumulé des 20 comptes ne représente pas la concentration exacte des portefeuilles uniques.",
        "Une autorité absente signifie qu'elle n'est pas indiquée dans les données retournées ; cela ne garantit pas l'absence de tous les risques."
      ]
    });
  } catch (error) {
    return json({
      error: "Impossible d'analyser ce token pour le moment.",
      details: error.message
    }, 502);
  }
};
