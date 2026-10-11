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

    const HELIUS_API_KEY = process.env.HELIUS_API_KEY;
    if (!HELIUS_API_KEY) {
      return json(
        { error: "Helius API key is not configured on the server." },
        500
      );
    }

    const response = await fetch(
      "https://mainnet.helius-rpc.com/?api-key=" + HELIUS_API_KEY,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: "my-id",
          method: "getAsset",
          params: { id: address }
        })
      }
    );

    if (!response.ok) {
      throw new Error("Helius HTTP " + response.status);
    }

    const data = await response.json();

    return json({ result: data.result || null });
  } catch (error) {
    return json(
      { error: "An unexpected error occurred while fetching chain info." },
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
