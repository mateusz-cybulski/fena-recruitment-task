async function readApiStatus(apiUrl: string) {
  try {
    const response = await fetch(`${apiUrl}/health`, { cache: "no-store" });
    return response.ok ? "available" : "unavailable";
  } catch {
    return "unavailable";
  }
}

export default async function Home() {
  const apiUrl = process.env.API_URL;
  const apiStatus = apiUrl ? await readApiStatus(apiUrl) : undefined;

  return (
    <main>
      <h1>Fena shop</h1>
      {apiStatus && <p>Orders API: {apiStatus}</p>}
    </main>
  );
}
