// signaling-server.js (Node + Express) – manual rooms + auto match by level
import express from "express";
import cors from "cors";

const app = express();
app.use(cors());
app.use(express.json());

// Manual rooms: { code: { offer, answer, hostPokemon, opponentPokemon, hostTime } }
const rooms = {};

// Auto-match queues by level range
const ranges = [
  { min: 1, max: 5 },
  { min: 6, max: 10 },
  { min: 11, max: 20 },
  { min: 21, max: 50 },
  { min: 51, max: 100 }
];
const queue = {}; // { idx: { opponentId, offer, pokemon, ts } }

function rangeIndex(level) {
  return ranges.findIndex(r => level >= r.min && level <= r.max);
}

// ---- Manual host/join ----
app.post("/host", (req,res)=>{
  const { roomCode, offer, pokemon } = req.body;
  if (!roomCode || !offer) return res.status(400).json({ error: "roomCode and offer required" });
  rooms[roomCode] = { offer, hostPokemon: pokemon || null, hostTime: Date.now() };
  res.json({ ok: true });
});

app.post("/join", (req,res)=>{
  const { roomCode, answer, pokemon } = req.body;
  const room = rooms[roomCode];
  if (!room) return res.status(404).json({ error: "No suitable match found." });
  room.answer = answer;
  room.opponentPokemon = pokemon || null;
  res.json({ ok: true });
});

app.get("/room/:code", (req,res)=>{
  const room = rooms[req.params.code];
  if (!room) return res.status(404).json({ error: "No suitable match found." });
  res.json(room);
});

// ---- Auto-match (level buckets) ----
app.post("/match", (req,res)=>{
  const { level, offer, pokemon } = req.body;
  const idx = rangeIndex(level);
  if (idx === -1) return res.status(400).json({ error: "Invalid level" });

  const opp = queue[idx];
  if (opp && Date.now() - opp.ts < 60_000) {
    const opponentId = opp.opponentId;
    const response = { matchFound: true, opponentId, offer: opp.offer, opponentPokemon: opp.pokemon };
    queue[idx] = undefined;
    return res.json(response);
  } else {
    const opponentId = Math.random().toString(36).slice(2,8);
    queue[idx] = { opponentId, offer, pokemon: pokemon || null, ts: Date.now() };
    return res.json({ matchFound: false, roomId: `auto-${opponentId}` });
  }
});

app.post("/answer", (req,res)=>{
  // Placeholder for symmetry / future notifications
  res.json({ ok: true });
});

// Cleanup stale rooms/queues
setInterval(()=>{
  const now = Date.now();
  for (const code of Object.keys(rooms)) {
    if (now - rooms[code].hostTime > 10*60_000) delete rooms[code];
  }
  for (const k of Object.keys(queue)) {
    const q = queue[k];
    if (q && now - q.ts > 60_000) queue[k] = undefined;
  }
}, 60_000);

const PORT = process.env.PORT || 8080;
app.listen(PORT, ()=>console.log("Signaling API listening on", PORT));
