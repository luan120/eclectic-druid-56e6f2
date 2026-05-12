import type { Config } from "@netlify/functions";
import { getDatabase } from "@netlify/database";

const DEFAULT_STATE = {
  jurados: ["Jurado 1", "Jurado 2", "Jurado 3"],
  cur: null,
  cat: null,
  pond: { amb: 33, soc: 33, eco: 34 },
  votos: {},
};

type Pond = { amb: number; soc: number; eco: number };
type Vote = { amb?: number; soc?: number; eco?: number; oa?: string; os?: string; oe?: string };
type State = {
  jurados?: string[];
  cur?: string | null;
  cat?: string | null;
  pond?: Pond;
  votos?: Record<string, Record<string, Record<string, Vote>>>;
};

const json = (body: unknown, init: ResponseInit = {}) =>
  Response.json(body, {
    ...init,
    headers: {
      "cache-control": "no-store",
      ...(init.headers || {}),
    },
  });

const asScore = (value: unknown) => {
  const n = Number(value || 0);
  return Number.isFinite(n) && n >= 0 && n <= 5 ? Math.trunc(n) : 0;
};

const cleanText = (value: unknown) => String(value || "").trim().slice(0, 5000);

const cleanPond = (pond: unknown): Pond => {
  const p = pond as Partial<Pond> | undefined;
  const next = {
    amb: Number(p?.amb ?? 33),
    soc: Number(p?.soc ?? 33),
    eco: Number(p?.eco ?? 34),
  };
  return next.amb + next.soc + next.eco === 100 ? next : DEFAULT_STATE.pond;
};

async function readState() {
  const db = getDatabase();
  const [settings] = await db.sql`
    SELECT pond FROM pnic_settings WHERE id = ${"pnic2026"}
  `;
  const jurors = await db.sql`
    SELECT name FROM pnic_jurors ORDER BY sort_order ASC, name ASC
  `;
  const votes = await db.sql`
    SELECT juror_name, category_id, invention_id, amb, soc, eco, oa, os, oe
    FROM pnic_votes
    ORDER BY juror_name ASC, category_id ASC, invention_id ASC
  `;

  const state = {
    ...DEFAULT_STATE,
    pond: settings?.pond || DEFAULT_STATE.pond,
    jurados: jurors.length ? jurors.map((row: Record<string, unknown>) => String(row.name)) : DEFAULT_STATE.jurados,
    votos: {} as Record<string, Record<string, Record<string, Vote>>>,
  };

  for (const row of votes as Array<Record<string, unknown>>) {
    const juror = String(row.juror_name);
    const category = String(row.category_id);
    const invention = String(row.invention_id);
    state.votos[juror] ||= {};
    state.votos[juror][category] ||= {};
    state.votos[juror][category][invention] = {
      amb: Number(row.amb || 0),
      soc: Number(row.soc || 0),
      eco: Number(row.eco || 0),
      oa: String(row.oa || ""),
      os: String(row.os || ""),
      oe: String(row.oe || ""),
    };
  }

  return state;
}

async function writeState(input: State) {
  const db = getDatabase();
  const pond = cleanPond(input.pond);
  const jurados = [...new Set((input.jurados || DEFAULT_STATE.jurados).map(cleanText).filter(Boolean))];
  const votos = input.votos || {};
  const client = (await db.pool.connect()) as {
    query: (text: string, values?: unknown[]) => Promise<unknown>;
    release: () => void;
  };

  try {
    await client.query("BEGIN");
    await client.query(
      `INSERT INTO pnic_settings (id, pond, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (id) DO UPDATE SET pond = EXCLUDED.pond, updated_at = NOW()`,
      ["pnic2026", JSON.stringify(pond)],
    );

    for (const [index, name] of jurados.entries()) {
      await client.query(
        `INSERT INTO pnic_jurors (name, sort_order, updated_at)
         VALUES ($1, $2, NOW())
         ON CONFLICT (name) DO UPDATE SET sort_order = EXCLUDED.sort_order, updated_at = NOW()`,
        [name, index],
      );
    }

    for (const juror of jurados) {
      const jurorVotes = votos[juror] || {};
      for (const [categoryId, inventions] of Object.entries(jurorVotes)) {
        for (const [inventionId, vote] of Object.entries(inventions || {})) {
          await client.query(
            `INSERT INTO pnic_votes (juror_name, category_id, invention_id, amb, soc, eco, oa, os, oe, updated_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
             ON CONFLICT (juror_name, category_id, invention_id)
             DO UPDATE SET amb = EXCLUDED.amb, soc = EXCLUDED.soc, eco = EXCLUDED.eco,
               oa = EXCLUDED.oa, os = EXCLUDED.os, oe = EXCLUDED.oe, updated_at = NOW()`,
            [
              juror,
              cleanText(categoryId),
              Number(inventionId),
              asScore(vote.amb),
              asScore(vote.soc),
              asScore(vote.eco),
              cleanText(vote.oa),
              cleanText(vote.os),
              cleanText(vote.oe),
            ],
          );
        }
      }
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export default async (req: Request) => {
  try {
    if (req.method === "GET") return json(await readState());

    if (req.method === "POST") {
      const body = (await req.json()) as State;
      await writeState(body);
      return json({ ok: true, state: await readState() });
    }

    if (req.method === "DELETE") {
      const db = getDatabase();
      await db.sql`DELETE FROM pnic_votes`;
      return json({ ok: true, state: await readState() });
    }

    return json({ error: "Method not allowed" }, { status: 405 });
  } catch (error) {
    console.error(error);
    return json({ error: "No se pudo sincronizar la información." }, { status: 500 });
  }
};

export const config: Config = {
  path: "/api/results",
};
