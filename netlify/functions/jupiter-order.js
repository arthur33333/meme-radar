
export const handler = async (event) => {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  };

  const json = (data, statusCode = 200) => ({
    statusCode,
    headers,
    body: JSON.stringify(data)
  });

  if (event.httpMethod !== "GET") {
    return json({ error: "Method not allowed" }, 405);
  }

  const apiKey = process.env.JUPITER_API_KEY;
  if (!apiKey) {
    return json({ error: "JUPITER_API_KEY is missing in Netlify environment variables" }, 500);
  }

  const params = event.queryStringParameters || {};
  const inputMint = "So11111111111111111111111111111111111111112";
  const outputMint = params.outputMint;
  const taker = params.taker;
  const amount = params.amount;

  const validAddress = (value) =>
    typeof value === "string" &&
    /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value);

  if (!validAddress(outputMint) || !validAddress(taker)) {
    return json({ error: "Invalid token mint or wallet address" }, 400);
  }

  if (!amount || !/^[1-9]\d*$/.test(amount)) {
    return json({ error: "Amount must be a positive integer in lamports" }, 400);
  }

  // Prevent unexpectedly large requests from this endpoint.
  if (BigInt(amount) > 100000000000000n) {
    return json({ error: "Amount exceeds the allowed limit" }, 400);
  }

  const query = new URLSearchParams({
    inputMint,
    outputMint,
    amount,
    taker,
    referralAccount: "38qTSBmBZY5UmHw4pbrBF1bU2pgJMUr1P8u8HzQuGoPUsvg",
    referralFee: "50"
  });

  try {
    const response = await fetch(
      "https://api.jup.ag/swap/v2/order?" + query.toString(),
      {
        headers: { "x-api-key": apiKey }
      }
    );

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      return json({
        error: "Jupiter order request failed",
        details: data
      }, response.status);
    }

    if (!data.transaction || !data.requestId) {
      return json({
        error: data.errorMessage || "Jupiter did not return a transaction",
        details: data
      }, 502);
    }

    return json(data);
  } catch (error) {
    return json({
      error: error.message || "Unable to contact Jupiter"
    }, 502);
  }
};
