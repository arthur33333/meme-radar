const RPC_URL = "https://mainnet.helius-rpc.com/?api-key=";

export default async function handler(request) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  };

  function reply(data, status) {
    return new Response(JSON.stringify(data), {
      status: status || 200,
      headers: headers
    });
  }

  if (request.method !== "GET") {
    return reply({ error: "Method not allowed." }, 405);
  }

  const apiKey = process.env.HELIUS_API_KEY;

  if (!apiKey) {
    return reply({ error: "HELIUS_API_KEY is not configured." }, 500);
  }

  const url = new URL(request.url);
  const address = (url.searchParams.get("address") || "").trim();

  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) {
    return reply({ error: "Invalid Solana token address." }, 400);
  }

  async function rpc(method, params) {
    const response = await fetch(RPC_URL + encodeURIComponent(apiKey), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: method,
        method: method,
        params: params
      })
    });

    if (!response.ok) {
      throw new Error("Helius HTTP " + response.status);
    }

    const body = await response.json();

    if (body.error) {
      throw new Error(body.error.message || "Helius RPC error");
    }

    return body.result;
  }

  try {
    let before = undefined;
    let oldestSignature = null;
    let oldestBlockTime = null;
    let scanned = 0;
    let pages = 0;
    const maxPages = 20;

    while (pages < maxPages) {
      const options = { limit: 100 };

      if (before) {
        options.before = before;
      }

      const signatures = await rpc("getSignaturesForAddress", [
        address,
        options
      ]);

      if (!Array.isArray(signatures) || signatures.length === 0) {
        break;
      }

      scanned += signatures.length;
      pages += 1;

      const last = signatures[signatures.length - 1];
      oldestSignature = last.signature;
      oldestBlockTime = last.blockTime || null;

      if (signatures.length < 100) {
        break;
      }

      before = last.signature;
    }

    let transaction = null;

    if (oldestSignature) {
      transaction = await rpc("getTransaction", [
        oldestSignature,
        {
          encoding: "jsonParsed",
          commitment: "confirmed",
          maxSupportedTransactionVersion: 0
        }
      ]);
    }

    const blockTime = transaction && transaction.blockTime
      ? transaction.blockTime
      : oldestBlockTime;

    const keys =
      transaction &&
      transaction.transaction &&
      transaction.transaction.message
        ? transaction.transaction.message.accountKeys || []
        : [];

    const firstAccount = keys[0];

    const initialWallet = typeof firstAccount === "string"
      ? firstAccount
      : firstAccount && firstAccount.pubkey
        ? firstAccount.pubkey
        : null;

    const ageSeconds = blockTime
      ? Math.max(0, Math.floor(Date.now() / 1000 - blockTime))
      : null;

    let ageLabel = "Unknown";

    if (ageSeconds !== null) {
      const days = Math.floor(ageSeconds / 86400);

      if (days >= 365) {
        ageLabel = Math.floor(days / 365) + " year(s)";
      } else if (days >= 30) {
        ageLabel = Math.floor(days / 30) + " month(s)";
      } else if (days >= 1) {
        ageLabel = days + " day(s)";
      } else {
        ageLabel = Math.max(1, Math.floor(ageSeconds / 3600)) + " hour(s)";
      }
    }

    const historyComplete = pages < maxPages;

    return reply({
      success: true,
      address: address,
      ageLabel: ageLabel,
      firstObservedAt: blockTime
        ? new Date(blockTime * 1000).toISOString()
        : null,
      ageIsApproximate: true,
      transactionsScanned: scanned,
      initialWallet: initialWallet,
      initialWalletLabel: initialWallet
        ? "Fee payer of the oldest transaction found; creator not confirmed"
        : "Unknown",
      historyComplete: historyComplete,
      explorerUrl: initialWallet
        ? "https://solscan.io/account/" + initialWallet
        : null,
      source: "Helius Solana RPC",
      warnings: [
        "The oldest transaction found may not be the token creation transaction.",
        "The initial transaction fee payer is not necessarily the creator.",
        "A new token can have an incomplete or unavailable transaction history."
      ]
    });
  } catch (error) {
    return reply({
      error: "Unable to retrieve token history.",
      details: error.message
    }, 502);
  }
}
