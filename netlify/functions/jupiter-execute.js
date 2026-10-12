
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

  if (event.httpMethod !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  const apiKey = process.env.JUPITER_API_KEY;
  if (!apiKey) {
    return json({ error: "JUPITER_API_KEY is missing in Netlify environment variables" }, 500);
  }

  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch {
    return json({ error: "Invalid JSON request" }, 400);
  }

  const { signedTransaction, requestId } = body;

  if (
    typeof signedTransaction !== "string" ||
    signedTransaction.length < 20 ||
    signedTransaction.length > 100000
  ) {
    return json({ error: "Invalid signed transaction" }, 400);
  }

  if (typeof requestId !== "string" || requestId.length < 5 || requestId.length > 200) {
    return json({ error: "Invalid Jupiter requestId" }, 400);
  }

  try {
    const response = await fetch("https://api.jup.ag/swap/v2/execute", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey
      },
      body: JSON.stringify({ signedTransaction, requestId })
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      return json({
        error: "Jupiter execution request failed",
        details: data
      }, response.status);
    }

    return json(data);
  } catch (error) {
    return json({
      error: error.message || "Unable to execute swap with Jupiter"
    }, 502);
  }
};
