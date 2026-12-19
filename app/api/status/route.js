import { NextResponse, connection } from "next/server";
import { getLocalDatabaseInfo } from "@/lib/pokeapi-db";

// Endpoint dinâmico para verificar a disponibilidade do servidor, data/hora atuais (UTC) e banco de dados
export async function GET() {
  await connection();

  const now = new Date();
  const timestamp = now.toISOString();
  const [date, timeWithMs] = timestamp.split("T");
  const time = timeWithMs.slice(0, 8);

  try {
    const database = await getLocalDatabaseInfo();

    return NextResponse.json(
      {
        status: "ok",
        date,
        time,
        timezone: "UTC",
        timestamp,
        database,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Erro interno ao consultar o banco de dados.";

    return NextResponse.json(
      {
        status: "error",
        date,
        time,
        timezone: "UTC",
        timestamp,
        database: {
          model: "PostgreSQL",
          version: null,
        },
        error: message,
      },
      {
        status: 503,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  }
}
