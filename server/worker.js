// server/src/index.ts
import { DurableObject } from "cloudflare:workers";

// src/core/solve.ts
var top = (x) => 31 - Math.clz32(x);
var bits = (x) => {
  let n = 0;
  for (; x; x &= x - 1) n++;
  return n;
};
function sureTricks(hands, lead, m, cap = 4e5) {
  const H3 = new Int32Array(16);
  hands.forEach((h, p) => h.forEach((c) => {
    H3[p * 4 + suitOf(c)] |= 1 << power(c, m);
  }));
  return solver(H3, teamOf(lead), m, cap).most(lead, hands[lead].length);
}
function solver(H3, us, m, cap = 4e5) {
  const T2 = m < 4 ? m : -1, seen = /* @__PURE__ */ new Map();
  let steps = cap;
  const all = (s) => H3[s] | H3[4 + s] | H3[8 + s] | H3[12 + s];
  const run = (p, s) => {
    let a = all(s), n = 0;
    const h = H3[p * 4 + s];
    while (a && h & 1 << top(a)) {
      a &= ~(1 << top(a));
      n++;
    }
    return n;
  };
  const quick = (p, r) => {
    let n = 0;
    const free = T2 < 0 || !(H3[(p + 1 & 3) * 4 + T2] | H3[(p + 3 & 3) * 4 + T2]);
    for (let s = 0; s < 4; s++) if (s === T2 || free) n += run(p, s);
    return Math.min(n, r);
  };
  const more = (p, r, t) => {
    if (t <= 0) return true;
    if (t > r) return false;
    if (--steps < 0) return false;
    const mine = teamOf(p) === us, q = quick(p, r);
    if (mine ? q >= t : r - q < t) return mine;
    if (T2 >= 0) {
      const a = run(p + 1 & 3, T2), b = run(p + 3 & 3, T2), o = Math.max(a, b);
      if (mine ? r - o < t : o >= t) return !mine;
    }
    let key = p + "";
    for (let s = 0; s < 4; s++) {
      let k = 1, a = all(s);
      while (a) {
        const b = 1 << top(a);
        a &= ~b;
        k = k * 4 + (H3[s] & b ? 0 : H3[4 + s] & b ? 1 : H3[8 + s] & b ? 2 : 3);
      }
      key += "," + k;
    }
    const known2 = seen.get(key) ?? 0 * 16 + 15, lo2 = known2 >> 4, hi2 = known2 & 15;
    if (t <= lo2) return true;
    if (t > hi2) return false;
    const w = play(p, 0, p, 0, 0, 0, r, t, 0, 0, 0, 0);
    if (steps >= 0) seen.set(key, w ? t << 4 | hi2 : lo2 << 4 | t - 1);
    return w;
  };
  const play = (p, n, bq, ls, bs, bp, r, t, u0, u1, u2, u3) => {
    if (n === 4) {
      const w = teamOf(bq) === us;
      return more(bq, r - 1, w ? t - 1 : t);
    }
    const ours = teamOf(p) === us, o = p * 4, follow = n && H3[o + ls], u = [u0, u1, u2, u3];
    const suits = follow ? [ls] : T2 >= 0 ? [T2, ...[0, 1, 2, 3].filter((s) => s !== T2).sort((a, b) => bits(H3[o + a]) - bits(H3[o + b]))] : [0, 1, 2, 3], mates = n && ((bq ^ p) & 1) === 0;
    for (const s of suits) {
      const h = H3[o + s];
      if (!h) continue;
      const a = all(s) | u[s];
      let prev = -1;
      const c = [];
      for (let k = 12; k >= 0; k--) {
        const b = 1 << k;
        if (!(a & b)) continue;
        if (h & b) {
          if (prev !== 1) c.push(k);
          else c[c.length - 1] = k;
          prev = 1;
        } else prev = 0;
      }
      if (n === 3 || mates) c.reverse();
      else if (n && s === ls && bs === ls && c[0] < bp) c.reverse();
      for (const k of c) {
        const b = 1 << k, wins = !n || (s === bs ? k > bp : s === T2);
        H3[o + s] &= ~b;
        const v = u.slice();
        v[s] |= b;
        const w = play(p + 1 & 3, n + 1, wins ? p : bq, n ? ls : s, wins ? s : bs, wins ? k : bp, r, t, v[0], v[1], v[2], v[3]);
        H3[o + s] |= b;
        if (steps < 0) return false;
        if (w === ours) return w;
      }
    }
    return !ours;
  };
  return {
    most(lead, r) {
      let lo2 = teamOf(lead) === us ? quick(lead, r) : 0, hi2 = r;
      while (lo2 < hi2) {
        const t = lo2 + hi2 + 1 >> 1, w = more(lead, r, t);
        if (steps < 0) return -1;
        if (w) lo2 = t;
        else hi2 = t - 1;
      }
      return lo2;
    },
    /** With n cards on the table and p to play: at least t of r tricks, this one included? null: too much work. */
    can(p, n, bq, ls, bs, bp, r, t, u) {
      steps = cap;
      const w = n ? play(p, n, bq, ls, bs, bp, r, t, u[0], u[1], u[2], u[3]) : more(p, r, t);
      return steps < 0 ? null : w;
    }
  };
}

// src/core/game.ts
var HAND = 12;
var GROUND = 4;
var NARAS = 5;
var TAKNARAS = 6;
var suitOf = (c) => c / 13 | 0;
var rankOf = (c) => c % 13;
var teamOf = (s) => s & 1;
var DEFAULTS = { target: 104, minBid: 7, allPass: "redeal" };
function power(c, m) {
  const r = rankOf(c);
  if (m === NARAS) return 12 - r;
  if (m === TAKNARAS) return r === 12 ? 12 : 11 - r;
  return r;
}
function winnerOf(trick, m) {
  let best = trick[0];
  for (const p of trick.slice(1)) {
    const a = suitOf(p.card), b = suitOf(best.card);
    if (a === b ? power(p.card, m) > power(best.card, m) : a === m) best = p;
  }
  return best.seat;
}
function legalCards(hand, trick) {
  if (!trick.length) return hand.slice();
  const s = suitOf(trick[0].card), f = hand.filter((c) => suitOf(c) === s);
  return f.length ? f : hand.slice();
}
var legalBids = (v) => {
  const top2 = Math.max(0, ...v.bids.map((b) => b ?? 0)), out = [];
  for (let n = Math.max(v.cfg.minBid, top2 + 1); n <= 13; n++) out.push(n);
  return out;
};
var mustBid = (v) => v.cfg.allPass === "dealer" && v.bids.filter((b) => b === 0).length === 3;
var legalModes = (bid) => bid === 13 ? [0, 1, 2, 3, 4, 5, 6] : [0, 1, 2, 3];
var legalRaises = (v) => {
  const out = [];
  if (v.phase !== "play" || v.turn !== v.hakem || v.raisedAt === v.done.length) return out;
  for (let n = v.bid + 1; n <= 13 - v.tricks[1 - teamOf(v.hakem)]; n++) out.push(n);
  return out;
};
var mayClaim = (v, seat, left) => v.phase === "play" && v.turn === seat && !v.trick.length && left > 1;
function holds(mine, others, m) {
  const of = (h, s) => h.filter((c) => suitOf(c) === s).map((c) => power(c, m)).sort((a, b) => b - a), trumps = m < 4 ? of(mine, m).length : 0;
  for (let s = 0; s < 4; s++) {
    const my = of(mine, s);
    for (const o of others) {
      const h = of(o.cards, s), len = Math.min(h.length, o.max);
      if (s === m && !o.mate && len > trumps) return false;
      if (s === m && !o.mate && !trumps && len) return false;
      const k = Math.min(my.length, len);
      if (!k) continue;
      if (o.mate) {
        const low = h.slice().reverse();
        for (let i = 0; i < k; i++) if (low[i] > my[k - 1 - i]) return false;
      } else if (my[k - 1] < h[0]) return false;
    }
  }
  return true;
}
var COUNTED = 8;
function fairClaim(hands, seat, m, n) {
  if (!n) return true;
  const len = hands[seat].length;
  if (n === len && holds(hands[seat], [1, 2, 3].map((k) => (seat + k) % 4).map((p) => ({ cards: hands[p], max: 13, mate: teamOf(p) === teamOf(seat) })), m)) return true;
  return len <= COUNTED && sureTricks(hands, seat, m, 3e6) >= n;
}
function rand(s) {
  s.rng = s.rng + 1831565813 | 0;
  let t = Math.imul(s.rng ^ s.rng >>> 15, 1 | s.rng);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
}
var below = (s, n) => Math.floor(rand(s) * n);
function gather(s) {
  const first = below(s, 2), pile = (t) => s.done.filter((d) => teamOf(winnerOf(d, s.mode)) === t).flatMap((d) => d.map((p) => p.card));
  return [...s.dropped, ...pile(first), ...pile(1 - first), ...s.trick.map((p) => p.card), ...s.hands.flatMap((h) => h.slice().sort((x, y) => x - y)), ...s.ground];
}
function usedPack(s) {
  const d = Array.from({ length: 52 }, (_, i) => i);
  for (let i = 51; i > 0; i--) {
    const j = below(s, i + 1);
    [d[i], d[j]] = [d[j], d[i]];
  }
  const hands = [0, 1, 2, 3].map((i) => d.slice(i * 13, i * 13 + 13)), piles = [[], []];
  let turn = 0;
  for (let k = 0; k < 13; k++) {
    const t = [];
    for (let i = 0; i < 4; i++) {
      const q = (turn + i) % 4, l = legalCards(hands[q], t), c = l[below(s, l.length)];
      hands[q].splice(hands[q].indexOf(c), 1);
      t.push({ seat: q, card: c });
    }
    turn = winnerOf(t, 0);
    piles[teamOf(turn)].push(...t.map((p) => p.card));
  }
  return [...piles[0], ...piles[1]];
}
function deal(s, pack) {
  for (let i = 3 + below(s, 2); i > 0; i--) {
    const k = 6 + below(s, 41);
    pack = [...pack.slice(k), ...pack.slice(0, k)];
  }
  const take = (n) => pack.splice(0, n), hands = [];
  if (s.log.length === 0) s.dealer = below(s, 4);
  for (let i = 0; i < 4; i++) {
    if (i === 3) s.ground = take(GROUND);
    hands[(s.dealer + i) % 4] = take(HAND);
  }
  s.hands = hands;
  s.dropped = [];
  if (s.log.length === 0) for (let c = 26; c < 39; c++) {
    const q = hands.findIndex((h) => h.includes(c));
    if (q >= 0) {
      s.dealer = q;
      s.club = c - 26;
      break;
    }
  }
  Object.assign(s, { phase: "bid", bids: [null, null, null, null], hakem: -1, bid: 0, mode: -1, trick: [], done: [], tricks: [0, 0], turn: s.dealer, raise: null, raisedAt: -1, raises: 0 });
}
var opener = (v, hakem, bid) => v.log.length && bid !== 13 ? v.dealer : hakem;
var nextLead = (lead, scores) => scores[1 - teamOf(lead)] > scores[teamOf(lead)] ? (lead + 1) % 4 : lead;
function newGame(seed2, cfg = {}) {
  const s = { v: 2, cfg: { ...DEFAULTS, ...cfg }, rng: seed2 | 0, scores: [0, 0], log: [] };
  deal(s, usedPack(s));
  return s;
}
var viewFor = (s, me) => {
  const { hands, rng, ground, ...rest } = s;
  return structuredClone({ ...rest, dropped: me === s.hakem ? s.dropped : [], me, hand: hands[me], counts: hands.map((h) => h.length) });
};
function scoreRound(hakem, bid, mode, tricks) {
  const t = teamOf(hakem), made = tricks[t] >= bid;
  return { hakem, bid, mode, tricks: [...tricks], made, team: made ? t : 1 - t, pts: bid === 13 ? 26 : made ? bid : bid * 2 };
}
function allowed(s, seat, a) {
  if (a.t === "next") return s.phase === "roundEnd";
  if (seat !== s.turn) return false;
  if (a.t === "bid") return s.phase === "bid" && (a.n === 0 ? !mustBid(s) : legalBids(s).includes(a.n));
  if (a.t === "drop") return s.phase === "drop" && a.cards.length === GROUND && new Set(a.cards).size === GROUND && a.cards.every((c) => s.hands[seat].includes(c));
  if (a.t === "mode") return s.phase === "mode" && legalModes(s.bid).includes(a.m);
  if (a.t === "raise") return seat === s.hakem && legalRaises(s).includes(a.n);
  if (a.t === "answer") return s.phase === "raise" && typeof a.yes === "boolean";
  if (a.t === "claim") {
    const k = s.hands[seat].length, n = a.n ?? k;
    return mayClaim(s, seat, k) && Number.isInteger(n) && n <= k && n >= (k > COUNTED ? k : 0);
  }
  return a.t === "play" && s.phase === "play" && legalCards(s.hands[seat], s.trick).includes(a.c);
}
function finish(s, ev, how) {
  const r = how === "fold" ? { hakem: s.hakem, bid: s.bid, mode: s.mode, tricks: [...s.tricks], made: true, team: teamOf(s.hakem), pts: s.bid } : scoreRound(s.hakem, s.bid, s.mode, s.tricks);
  if (how) r.how = how;
  s.scores[r.team] += r.pts;
  s.log.push(r);
  ev.push({ t: "round", log: r });
  if (s.scores[r.team] >= s.cfg.target) {
    s.phase = "gameEnd";
    ev.push({ t: "game", team: r.team });
  } else s.phase = "roundEnd";
}
function apply(s, seat, a) {
  if (!allowed(s, seat, a)) throw new Error("illegal " + JSON.stringify(a) + " by " + seat);
  const ev = [];
  if (a.t === "next") {
    s.dealer = nextLead(s.dealer, s.scores);
    deal(s, gather(s));
    ev.push({ t: "deal", dealer: s.dealer });
  } else if (a.t === "bid") {
    s.bids[seat] = a.n;
    ev.push({ t: "bid", seat, n: a.n });
    if (a.n < 13 && s.bids.some((b) => b === null)) s.turn = (seat + 1) % 4;
    else {
      const top2 = Math.max(...s.bids.map((b) => b ?? 0));
      if (!top2) {
        ev.push({ t: "redeal" });
        deal(s, gather(s));
        ev.push({ t: "deal", dealer: s.dealer });
      } else {
        s.hakem = s.turn = s.bids.indexOf(top2);
        s.bid = top2;
        s.phase = "drop";
        ev.push({ t: "hakem", seat: s.hakem, bid: top2 });
        s.hands[s.hakem].push(...s.ground);
        s.ground = [];
        ev.push({ t: "pick", seat: s.hakem });
      }
    }
  } else if (a.t === "drop") {
    s.hands[seat] = s.hands[seat].filter((c) => !a.cards.includes(c));
    s.dropped = a.cards.slice();
    s.tricks[teamOf(seat)] = 1;
    s.phase = "mode";
    ev.push({ t: "drop", seat });
  } else if (a.t === "mode") {
    s.mode = a.m;
    s.phase = "play";
    s.turn = opener(s, seat, s.bid);
    ev.push({ t: "mode", seat, m: a.m });
  } else if (a.t === "raise") {
    s.raise = { n: a.n, asked: 0 };
    s.raisedAt = s.done.length;
    s.raises = (s.raises ?? 0) + 1;
    s.phase = "raise";
    s.turn = (seat + 1) % 4;
    ev.push({ t: "raise", seat, n: a.n });
  } else if (a.t === "answer") {
    const last = s.raise.asked === 1, n = s.raise.n;
    ev.push({ t: "answer", seat, yes: a.yes, bid: a.yes ? n : s.bid, done: last || !a.yes });
    if (!a.yes) {
      s.raise = null;
      finish(s, ev, "fold");
    } else if (last) {
      s.raise = null;
      s.bid = n;
      s.phase = "play";
      s.turn = s.hakem;
    } else {
      s.raise.asked = 1;
      s.turn = (seat + 2) % 4;
    }
  } else if (a.t === "claim") {
    const k = s.hands[seat].length, n = a.n ?? k, ok = fairClaim(s.hands, seat, s.mode, n), t = teamOf(seat);
    ev.push({ t: "claim", seat, ok, n, cards: s.hands[seat].slice() });
    if (ok) {
      s.tricks[t] += n;
      s.tricks[1 - t] += k - n;
    } else s.tricks[1 - t] += k;
    finish(s, ev, "claim");
  } else {
    const h = s.hands[seat];
    h.splice(h.indexOf(a.c), 1);
    const cut = s.trick.length > 0 && suitOf(a.c) === s.mode && suitOf(s.trick[0].card) !== s.mode;
    s.trick.push({ seat, card: a.c });
    ev.push({ t: "play", seat, card: a.c, cut });
    if (s.trick.length < 4) s.turn = (seat + 1) % 4;
    else {
      const w = winnerOf(s.trick, s.mode);
      s.tricks[teamOf(w)]++;
      s.done.push(s.trick);
      ev.push({ t: "trick", seat: w, plays: s.trick });
      s.trick = [];
      s.turn = w;
      const t = teamOf(s.hakem);
      if (s.tricks[t] >= s.bid || s.tricks[1 - t] > 13 - s.bid) {
        finish(s, ev);
      }
    }
  }
  return ev;
}

// src/core/ai.ts
var bitOf = (c, m) => 1 << power(c, m);
var cardOf = (s, p, m) => s * 13 + (m === NARAS ? 12 - p : m === TAKNARAS ? p === 12 ? 12 : 11 - p : p);
var hi = (x) => 31 - Math.clz32(x);
var lo = (x) => 31 - Math.clz32(x & -x);
var count = (x) => {
  let n = 0;
  for (; x; x &= x - 1) n++;
  return n;
};
var F = new Float64Array(20);
var CLUMP = 0.8;
var T = { suit: 0, p: 0 };
var OPT = {
  lead: true,
  infer: true,
  exact: 5,
  mult: 1,
  habit: 1,
  bar: 0.4,
  /** Trust in the own hand while bidding. */
  shade: 0
};
var cutBy = (H3, seat, s, m) => {
  const a = (seat + 1 & 3) * 4, b = (seat + 3 & 3) * 4;
  return !H3[a + s] && H3[a + m] !== 0 || !H3[b + s] && H3[b + m] !== 0;
};
function policy(H3, R3, seat, m, hak, n, ls, bs, bp, bseat) {
  const o = seat * 4;
  if (!n) {
    const mine = m < 4 ? H3[o + m] : 0, theirs = m < 4 ? H3[(seat + 1 & 3) * 4 + m] | H3[(seat + 3 & 3) * 4 + m] : 0;
    const rest = m < 4 ? R3[m] & ~mine : 0;
    if (mine && theirs && teamOf(seat) === teamOf(hak) && count(mine) >= 2 && (mine > rest || count(mine) > count(rest))) {
      T.suit = m;
      T.p = hi(mine);
      return;
    }
    let best2 = -1, bl = -1;
    for (let s = 0; s < 4; s++) {
      const h = H3[o + s];
      if (!h || s === m) continue;
      if (h > (R3[s] & ~h)) {
        const l = 20 - count(h) - (OPT.lead && theirs && cutBy(H3, seat, s, m) ? 40 : 0);
        if (l > bl) {
          bl = l;
          best2 = s;
        }
      }
    }
    if (best2 >= 0) {
      T.suit = best2;
      T.p = hi(H3[o + best2]);
      return;
    }
    bl = -99;
    for (let s = 0; s < 4; s++) {
      const h = H3[o + s];
      if (!h || s === m) continue;
      const l = count(h) + (OPT.lead && m < 4 ? cutBy(H3, seat, s, m) ? -8 : !H3[(seat + 2 & 3) * 4 + s] && H3[(seat + 2 & 3) * 4 + m] ? 8 : 0 : 0);
      if (l > bl) {
        bl = l;
        best2 = s;
      }
    }
    if (best2 < 0) best2 = m;
    T.suit = best2;
    T.p = lo(H3[o + best2]);
    return;
  }
  const mates = ((bseat ^ seat) & 1) === 0, last = n === 3, f = H3[o + ls];
  if (f) {
    T.suit = ls;
    const beat = bs === ls ? f & ~((2 << bp) - 1) : 0;
    if (!beat) {
      T.p = lo(f);
      return;
    }
    if (last) {
      T.p = mates ? lo(f) : lo(beat);
      return;
    }
    const top2 = hi(f), out = R3[ls] & ~f;
    if (n === 2) {
      T.p = mates && !(out & (1 << top2) - 1 & ~((2 << bp) - 1)) ? lo(f) : top2;
      return;
    }
    T.p = 1 << top2 > out ? top2 : lo(f);
    return;
  }
  if (m < 4 && H3[o + m] && !(mates && (last || bs === m || 1 << bp > R3[ls]))) {
    const t = H3[o + m], beat = bs === m ? t & ~((2 << bp) - 1) : t;
    if (beat) {
      T.suit = m;
      T.p = lo(beat);
      return;
    }
  }
  let best = -1, low = 99;
  for (let s = 0; s < 4; s++) {
    const h = H3[o + s];
    if (!h || s === m) continue;
    const v = lo(h) * 4 + count(h);
    if (v < low) {
      low = v;
      best = s;
    }
  }
  if (best < 0) best = m;
  T.suit = best;
  T.p = lo(H3[o + best]);
}
function rollout(H3, R3, m, hak, turn, n, ls, bs, bp, bseat, left) {
  let won = 0;
  while (left > 0) {
    policy(H3, R3, turn, m, hak, n, ls, bs, bp, bseat);
    const s = T.suit, p = T.p, b = 1 << p;
    H3[turn * 4 + s] &= ~b;
    R3[s] &= ~b;
    if (!n) {
      ls = s;
      bs = s;
      bp = p;
      bseat = turn;
    } else if (s === bs ? p > bp : s === m) {
      bs = s;
      bp = p;
      bseat = turn;
    }
    if (++n === 4) {
      if (teamOf(bseat) === teamOf(hak)) won++;
      turn = bseat;
      n = 0;
      left--;
    } else turn = turn + 1 & 3;
  }
  return won;
}
function guess(v, m, unseen, voids, H3) {
  const need = v.counts.slice();
  need[v.me] = 0;
  need[4] = unseen.length - need[0] - need[1] - need[2] - need[3];
  for (let i = unseen.length - 1; i > 0; i--) {
    const j = Math.random() * (i + 1) | 0;
    const t = unseen[i];
    unseen[i] = unseen[j];
    unseen[j] = t;
  }
  const free = [0, 1, 2, 3].map((s) => [0, 1, 2, 3].filter((p) => p !== v.me && !voids[p * 4 + s]).length);
  const order = unseen.slice().sort((a, b) => free[suitOf(a)] - free[suitOf(b)]), thrown = v.phase === "play" || v.phase === "raise";
  H3.fill(0);
  for (const c of v.hand) H3[v.me * 4 + suitOf(c)] |= bitOf(c, m);
  const w = [0, 0, 0, 0, 0];
  for (let i = 0; i < 20; i++) F[i] = Math.exp((Math.random() + Math.random() + Math.random() - 1.5) * CLUMP);
  for (const c of order) {
    const s = suitOf(c);
    let sum = 0;
    for (let p2 = 0; p2 < 5; p2++) sum += w[p2] = need[p2] <= 0 ? 0 : p2 === 4 ? need[4] * (!thrown ? 1 : s === m ? 0.03 : power(c, m) > 10 ? 0.15 : 1.5) : voids[p2 * 4 + s] ? 0 : need[p2] * F[p2 * 4 + s] * (p2 === v.hakem && s === m ? 2.2 : 1);
    let p = 0;
    if (sum) {
      let r = Math.random() * sum;
      while (p < 4 && (r -= w[p]) >= 0) p++;
      while (!w[p]) p = (p + 4) % 5;
    } else while (need[p] <= 0) p++;
    H3[p * 4 + s] |= bitOf(c, m);
    need[p]--;
  }
}
function clues(v) {
  const out = [], m = v.mode, later = [0, 1, 2, 3].map(() => new Int32Array(4));
  for (const t of [...v.done, v.trick].reverse()) for (let n = t.length - 1; n >= 0; n--) {
    const { seat, card } = t[n], s = suitOf(card), p = power(card, m);
    later[seat][s] |= 1 << p;
    if (seat === v.me) continue;
    let ls = s, bs = s, bp = -1, b = seat;
    for (let i = 0; i < n; i++) {
      const q = suitOf(t[i].card), w = power(t[i].card, m);
      if (!i) {
        ls = bs = q;
        bp = w;
        b = t[i].seat;
      } else if (q === bs ? w > bp : q === m) {
        bs = q;
        bp = w;
        b = t[i].seat;
      }
    }
    out.push({ seat, n, s, p, ls, bs, bp, mates: n > 0 && ((b ^ seat) & 1) === 0, later: later[seat].slice() });
  }
  return out;
}
function fits(H3, m, cs) {
  let w = 1;
  for (const c of cs) {
    const h = H3[c.seat * 4 + c.s] | c.later[c.s], low = lo(h), top2 = hi(h);
    if (!c.n) {
      continue;
    }
    if (c.s === c.ls) {
      const beat = c.bs === c.ls ? h & ~((2 << c.bp) - 1) : 0;
      if (!beat || c.n === 3 && c.mates) {
        if (low < c.p) w *= 0.45;
      } else if (c.n === 3) {
        if (c.p < c.bp) w *= 0.12;
        else if (lo(beat) < c.p) w *= 0.5;
      } else if (c.n === 2) {
        if (c.p < c.bp) w *= c.mates ? 0.7 : 0.25;
        else if (top2 > c.p) w *= 0.45;
      } else if (c.p > c.bp ? lo(beat) < c.p && top2 > c.p : low < c.p) w *= 0.5;
    } else if (c.s === m) {
      if (c.bs !== m && low < c.p) w *= 0.5;
    } else {
      if (low < c.p) w *= 0.5;
      const t = m < 4 ? H3[c.seat * 4 + m] | c.later[m] : 0;
      if (t && !c.mates && (c.bs !== m || hi(t) > c.bp)) w *= c.n === 3 ? 0.12 : 0.4;
    }
    if (w < 0.02) return 0.02;
  }
  return w;
}
function guessWell(v, m, unseen, voids, H3, cs) {
  for (let k = 0; k < 8; k++) {
    guess(v, m, unseen, voids, H3);
    if (!OPT.infer || !cs.length || Math.random() < fits(H3, m, cs)) return;
  }
}
function shed(H3, o, m, style) {
  for (let k = 0; k < 4; k++) {
    let bs = -1, bp = 0, bv = 1e9;
    for (let s = 0; s < 4; s++) {
      const h = H3[o + s];
      if (!h) continue;
      const n = count(h), p = lo(h);
      const v = s === m ? 100 + p : p + (p === 12 ? 30 : p === 11 && n > 1 ? 14 : 0) + (m < 4 ? style === 1 ? n * 3 : style === 2 ? n * 0.4 : n * 1.6 : -n * 0.8);
      if (v < bv) {
        bv = v;
        bs = s;
        bp = p;
      }
    }
    H3[o + bs] &= ~(1 << bp);
  }
}
function known(v) {
  const seen = /* @__PURE__ */ new Set([...v.hand, ...v.dropped]), voids = Array(16).fill(false);
  for (const t of [...v.done, v.trick]) t.forEach((p, i) => {
    seen.add(p.card);
    const l = suitOf(t[0].card);
    if (i && suitOf(p.card) !== l) voids[p.seat * 4 + l] = true;
  });
  return { unseen: Array.from({ length: 52 }, (_, i) => i).filter((c) => !seen.has(c)), voids };
}
var H = new Int32Array(20);
var H2 = new Int32Array(20);
var R = new Int32Array(4);
var R2 = new Int32Array(4);
var W = new Int32Array(16);
var fillR = () => {
  for (let s = 0; s < 4; s++) R[s] = H[s] | H[4 + s] | H[8 + s] | H[12 + s];
};
function chances(v, m, times, style = 0, bid = v.bid) {
  const { unseen, voids } = known(v), hist = Array(15).fill(0), o = v.me * 4, w = { ...v, hakem: -1 };
  for (let i = 0; i < times; i++) {
    guess(w, m, unseen, voids, H);
    if (v.phase === "bid") for (let s = 0; s < 4; s++) H[o + s] |= H[16 + s];
    if (v.phase !== "mode") shed(H, o, m, style);
    fillR();
    hist[1 + rollout(H, R, m, v.me, opener(v, v.me, bid), 0, 0, 0, 0, 0, HAND)]++;
  }
  for (let n = 13; n >= 0; n--) hist[n] += hist[n + 1];
  return hist.map((x) => x / times);
}
var gain = (n, p) => n === 13 ? 26 * (2 * p - 1) : n * (3 * p - 2);
function bestMode(v, modes, times, n) {
  let out = { m: modes[0], ev: -99, n: 0 };
  for (const m of modes) {
    const p = chances(v, m, times, 0, n ?? (m > 3 ? 13 : 0));
    if (!n && m < 4 && v.log.length && v.dealer !== v.me && p[11] > 0.1) p[13] = chances(v, m, times, 0, 13)[13];
    for (const k of n ? [n] : legalBids(v)) {
      if (m > 3 && k !== 13) continue;
      const q = Math.min(1, p[k] + OPT.shade * p[k] * (1 - p[k])), ev = gain(k, q) + q * 0.01;
      if (ev > out.ev) out = { m, ev, n: k };
    }
  }
  return out;
}
var TIMES = [24, 80, 160];
var SAMPLES = [0, 40, 120];
function decide(v, level) {
  if (v.phase === "bid") {
    const all = legalBids(v);
    if (!all.length) return { t: "bid", n: 0 };
    const b = bestMode(v, [0, 1, 2, 3, ...level ? [4, 5, 6] : []], TIMES[level]);
    const rival = v.scores[1 - teamOf(v.me)], bar = rival > v.cfg.target - 16 ? -1.5 : level === 0 ? 1.5 : OPT.bar;
    if (b.ev > bar) return { t: "bid", n: b.n };
    return { t: "bid", n: mustBid(v) ? all[0] : 0 };
  }
  if (v.phase === "drop") {
    let best = { ev: -99, m: 0, style: 0 };
    for (const m2 of legalModes(v.bid)) for (const style2 of level ? [0, 1, 2] : [0]) {
      const p = chances(v, m2, TIMES[level], style2), ev = p[v.bid] + p[Math.min(13, v.bid + 1)] * 0.1;
      if (ev > best.ev) best = { ev, m: m2, style: style2 };
    }
    const { m, style } = best;
    H.fill(0);
    for (const c of v.hand) H[suitOf(c)] |= bitOf(c, m);
    shed(H, 0, m, style);
    return { t: "drop", cards: v.hand.filter((c) => !(H[suitOf(c)] & bitOf(c, m))) };
  }
  if (v.phase === "mode") return { t: "mode", m: bestMode(v, legalModes(v.bid), TIMES[level] * 2, v.bid).m };
  if (v.phase === "raise") {
    const n = v.raise.n, b = v.bid, ht = teamOf(v.hakem), p = odds(v, [30, 70, 140][level])[n], q = p + (1 - p) * 0.3, bar = n === 13 ? (26 + b) / 52 : (2 * n + b) / (3 * n);
    if (v.scores[ht] + b >= v.cfg.target) return { t: "answer", yes: p < 0.995 };
    return { t: "answer", yes: q < bar - Math.random() * [0.25, 0.15, 0.08][level] };
  }
  const legal = sensible(v);
  return { t: "play", c: legal.length === 1 ? legal[0] : level === 0 ? easyCard(v, legal) : bestCard(v, legal, SAMPLES[level]) };
}
function odds(v, times) {
  const { unseen, voids } = known(v), m = v.mode, t = onTable(v), ht = teamOf(v.hakem), n = v.trick.length, hist = Array(15).fill(0);
  const cs = clues(v);
  for (let i = 0; i < times; i++) {
    guessWell(v, m, unseen, voids, H, cs);
    fillR();
    v.trick.forEach((c) => {
      R[suitOf(c.card)] |= bitOf(c.card, m);
    });
    hist[v.tricks[ht] + rollout(H, R, m, v.hakem, v.phase === "raise" ? v.hakem : v.turn, n, t.ls, t.bs, t.bp, t.b, HAND - v.done.length)]++;
  }
  for (let k = 13; k >= 0; k--) hist[k] += hist[k + 1];
  return hist.map((x) => x / times);
}
function think(v, level) {
  if (v.phase === "play" && mayClaim(v, v.me, v.hand.length)) {
    const { unseen, voids } = known(v);
    const others = [1, 2, 3].map((k) => (v.me + k) % 4).map((p) => ({ cards: unseen.filter((c) => !voids[p * 4 + suitOf(c)]), max: v.counts[p], mate: false }));
    if (holds(v.hand, others, v.mode)) return { t: "claim", n: v.hand.length };
    if (v.hand.length <= 5) {
      let n = -1, same = true;
      for (let k = 0; k < 120 && same; k++) {
        guess(v, v.mode, unseen, voids, H);
        const hands = [0, 1, 2, 3].map((p) => {
          const h = [];
          for (let s = 0; s < 4; s++) for (let q = 0; q < 13; q++) if (H[p * 4 + s] & 1 << q) h.push(cardOf(s, q, v.mode));
          return h;
        });
        const x = sureTricks(hands, v.me, v.mode);
        if (x < 0 || n >= 0 && x !== n) same = false;
        n = x;
      }
      if (same) return { t: "claim", n };
    }
  }
  const more = v.me === v.hakem && !v.raises ? legalRaises(v) : [];
  if (more.length) {
    const p = odds(v, [24, 60, 120][level]), sure = more.filter((n) => p[n] >= 0.88).at(-1);
    if (sure && Math.random() < 0.09) return { t: "raise", n: sure };
    if (p[v.bid] < 0.4 && Math.random() < [0.03, 0.06, 0.08][level]) return { t: "raise", n: more[Math.random() < 0.3 && more.length > 1 ? 1 : 0] };
  }
  return decide(v, level);
}
function onTable(v) {
  const m = v.mode;
  let ls = 0, bs = 0, bp = 0, b = 0;
  v.trick.forEach((t, i) => {
    const s = suitOf(t.card), p = power(t.card, m);
    if (!i) {
      ls = bs = s;
      bp = p;
      b = t.seat;
    } else if (s === bs ? p > bp : s === m) {
      bs = s;
      bp = p;
      b = t.seat;
    }
  });
  return { ls, bs, bp, b };
}
function sensible(v) {
  const legal = legalCards(v.hand, v.trick), n = v.trick.length, m = v.mode;
  if (legal.length < 2) return legal;
  if (!n) return OPT.habit & 1 ? leads(v, legal) : legal;
  const { ls, bs, bp, b } = onTable(v), up = (x) => x.slice().sort((p, q) => power(p, m) - power(q, m)), mates = teamOf(b) === teamOf(v.me), { unseen, voids } = known(v);
  const nextVoid = n < 3 && voids[(v.me + 1 & 3) * 4 + ls];
  const between = (lo2, hi2) => unseen.some((c) => suitOf(c) === ls && power(c, m) > lo2 && power(c, m) < hi2);
  if (suitOf(legal[0]) === ls) {
    const f = up(legal), beat = bs === ls ? f.filter((c) => power(c, m) > bp) : [], top2 = f[f.length - 1];
    if (!beat.length || n === 3 && mates) return [f[0]];
    if (n === 3) return [beat[0]];
    if (n === 2) return mates && (nextVoid || !between(bp, power(top2, m))) ? [f[0]] : [nextVoid ? beat[0] : top2];
    const sure = !unseen.some((c) => suitOf(c) === ls && power(c, m) > power(top2, m));
    return [...new Set(sure ? [f[0], top2] : [f[0], beat[0], top2])];
  }
  const trumps = m < 4 ? up(legal.filter((c) => suitOf(c) === m)) : [], cut = trumps.filter((c) => bs !== m || power(c, m) > bp)[0];
  const small = [0, 1, 2, 3].filter((s) => s !== m).map((s) => up(legal.filter((c) => suitOf(c) === s))[0]).filter((c) => c !== void 0), away = small.length ? small : [trumps[0]];
  if (cut === void 0 || mates && (n === 3 || bs === m || !nextVoid && !between(bp, 13))) return away;
  return n === 3 ? [cut] : [.../* @__PURE__ */ new Set([cut, ...away])];
}
function leads(v, legal) {
  const m = v.mode, { unseen, voids } = known(v), foes = [v.me + 1 & 3, v.me + 3 & 3], mate = v.me + 2 & 3, P = (c) => power(c, m), out = [];
  const trumpsOut = m < 4 ? unseen.filter((c) => suitOf(c) === m) : [], armed = (p) => trumpsOut.length > 0 && !voids[p * 4 + m], foeTrumps = foes.some(armed);
  const cutters = [];
  for (let s = 0; s < 4; s++) {
    const h = legal.filter((c) => suitOf(c) === s).sort((a, b) => P(b) - P(a));
    if (!h.length) continue;
    const over = unseen.filter((c) => suitOf(c) === s && P(c) > P(h[0])).length, tops = h.filter((c) => !unseen.some((x) => suitOf(x) === s && P(x) > P(c)));
    if (s === m) {
      if (tops.length) {
        out.push(tops[0]);
        if (v.me === v.hakem && foeTrumps && h.length >= 3) return [tops[0], ...sideTops(v, legal, unseen, voids, foes)];
      } else out.push(h[h.length - 1], ...over === 1 && h.length > 2 ? [h[0]] : []);
      continue;
    }
    const cut = foeTrumps && foes.some((p) => armed(p) && voids[p * 4 + s]) && !(voids[mate * 4 + s] && armed(mate));
    const best = tops.length ? [tops[0]] : [h[h.length - 1], ...h.length > 1 && P(h[0]) >= 9 && !unseen.some((x) => suitOf(x) === s && P(x) > P(h[1]) && P(x) < P(h[0])) ? [h[0]] : []];
    (cut ? cutters : out).push(...best);
  }
  if (m < 4 && !foeTrumps) {
    const side = [...out, ...cutters].filter((c) => suitOf(c) !== m);
    if (side.length) return side;
  }
  return out.length ? out : cutters;
}
var sideTops = (v, legal, unseen, voids, foes) => [0, 1, 2, 3].filter((s) => s !== v.mode && !foes.some((p) => voids[p * 4 + s])).map((s) => legal.filter((c) => suitOf(c) === s).sort((a, b) => power(b, v.mode) - power(a, v.mode))[0]).filter((c) => c !== void 0 && !unseen.some((x) => suitOf(x) === suitOf(c) && power(x, v.mode) > power(c, v.mode)));
function easyCard(v, legal) {
  if (Math.random() < 0.22) return legal[Math.random() * legal.length | 0];
  const { unseen, voids } = known(v);
  guess(v, v.mode, unseen, voids, H);
  fillR();
  const { ls, bs, bp, b } = onTable(v);
  policy(H, R, v.me, v.mode, v.hakem, v.trick.length, ls, bs, bp, b);
  const c = cardOf(T.suit, T.p, v.mode);
  return legal.includes(c) ? c : legal[0];
}
function bestCard(v, legal, times) {
  const { unseen, voids } = known(v), m = v.mode, tab = onTable(v), n = v.trick.length;
  const ht = teamOf(v.hakem), mine = teamOf(v.me) === ht, need = v.bid - v.tricks[ht], left = HAND - v.done.length;
  const gone = /* @__PURE__ */ new Set();
  v.done.forEach((t) => t.forEach((p) => gone.add(p.card)));
  const tries = legal.filter((c) => {
    for (let p = power(c, m) - 1; p >= 0; p--) {
      const d = cardOf(suitOf(c), p, m);
      if (gone.has(d)) continue;
      return !legal.includes(d);
    }
    return true;
  });
  if (tries.length === 1) return tries[0];
  const cs = clues(v), exact = left <= OPT.exact, u = [0, 0, 0, 0], sum = tries.map(() => 0), end = Date.now() + 260;
  times *= OPT.mult;
  for (let k = 0; k < times && (k < 12 || Date.now() < end); k++) {
    guessWell(v, m, unseen, voids, H, cs);
    fillR();
    v.trick.forEach((t) => {
      R[suitOf(t.card)] |= bitOf(t.card, m);
    });
    if (exact) W.set(H.subarray(0, 16));
    const sol = exact ? solver(W, ht, m, 6e3) : null;
    for (let i = 0; i < tries.length; i++) {
      H2.set(H);
      R2.set(R);
      const s = suitOf(tries[i]), p = power(tries[i], m);
      H2[v.me * 4 + s] &= ~(1 << p);
      R2[s] &= ~(1 << p);
      let { ls, bs, bp, b } = tab, won = 0, turn = v.me + 1 & 3, c = n + 1, l = left;
      if (!n) {
        ls = bs = s;
        bp = p;
        b = v.me;
      } else if (s === bs ? p > bp : s === m) {
        bs = s;
        bp = p;
        b = v.me;
      }
      if (c === 4) {
        if (teamOf(b) === ht) won++;
        turn = b;
        c = 0;
        l--;
      }
      let sure = null;
      if (sol) {
        const o = v.me * 4 + s;
        W[o] &= ~(1 << p);
        u.fill(0);
        if (c) {
          v.trick.forEach((t) => {
            u[suitOf(t.card)] |= bitOf(t.card, m);
          });
          u[s] |= 1 << p;
        }
        sure = l ? sol.can(turn, c, b, ls, bs, bp, l, need - won, u) : won >= need;
        W[o] |= 1 << p;
      }
      won += rollout(H2, R2, m, v.hakem, turn, c, ls, bs, bp, b, l);
      const val = sure === null ? (won >= need ? 1 : 0) + won * 0.03 : (sure ? 1 : 0) + (won >= need ? 0.25 : 0) + won * 0.01;
      sum[i] += mine ? val : -val;
    }
  }
  let bi = 0;
  for (let i = 1; i < sum.length; i++) if (sum[i] > sum[bi] + 1e-9 || Math.abs(sum[i] - sum[bi]) < 1e-9 && power(tries[i], m) < power(tries[bi], m)) bi = i;
  return tries[bi];
}

// server/src/room.ts
var TURN = 3e4;
var LONG = 45e3;
var GONE = 15e3;
var QUICK = 15e3;
var KEEP = 30 * 6e4;
var SHOW = { deal: 4600, bid: 1e3, redeal: 1200, hakem: 1300, pick: 1500, drop: 1e3, mode: 1600, play: 480, trick: 1300, raise: 2400, answer: 1900, claim: 3200, round: 400, game: 400 };
var newRoom = (code2, pub) => ({ code: code2, pub, host: "", cfg: { target: pub ? 52 : 104, minBid: 7, allPass: "redeal" }, seats: [null, null, null, null], bots: [1, 2, 3, 1], game: null, ready: [], deadline: 0, emptyAt: 0 });
var clean = (s) => String(s ?? "").replace(/[\p{C}<>&"']/gu, (m) => m === "\u200C" ? m : "").trim().slice(0, 14) || "\u0645\u0647\u0645\u0648\u0646";
var Table = class {
  out = [];
  r;
  now;
  seed;
  constructor(r, now, seed2) {
    this.r = r;
    this.now = now;
    this.seed = seed2;
  }
  seatOf(pid) {
    return this.r.seats.findIndex((s) => s?.pid === pid);
  }
  tell(m) {
    this.r.seats.forEach((s, i) => {
      if (s?.on) this.out.push([i, m]);
    });
  }
  active() {
    return this.r.seats.some((s) => s?.on && !s.away);
  }
  /** The computer plays for an empty chair, for someone who is away, and for someone whose line is gone and whose time ran out once. */
  auto(i) {
    const s = this.r.seats[i];
    return !s || s.away || !s.on && s.miss > 0;
  }
  info() {
    const { code: code2, pub, cfg, seats, bots, game, deadline } = this.r;
    seats.forEach((me, i) => {
      if (me?.on) this.out.push([i, { t: "room", code: code2, pub, cfg, me: i, host: this.seatOf(this.r.host), started: !!game, left: !game && deadline ? deadline - this.now() : 0, seats: seats.map((s, k) => s ? { name: s.name, ava: s.ava, on: s.on, away: s.away } : { bot: bots[k] }) }]);
    });
  }
  sit(i, s) {
    this.r.seats[i] = s;
    if (!s) {
      const used = this.r.seats.flatMap((x, k) => x || k === i ? [] : [this.r.bots[k]]);
      this.r.bots[i] = [1, 2, 3].find((b) => !used.includes(b)) ?? 1;
    }
  }
  join(pid, name, ava) {
    let i = this.seatOf(pid);
    const r = this.r, a = Math.min(11, Math.max(0, Number(ava) | 0));
    if (i < 0) {
      i = [0, 2, 1, 3].find((k) => !r.seats[k]) ?? -1;
      if (i < 0) return false;
      r.seats[i] = { pid, name: clean(name), ava: a, on: true, away: false, miss: 0 };
    } else Object.assign(r.seats[i], { name: clean(name), ava: a, on: true, away: false, miss: 0 });
    if (this.seatOf(r.host) < 0) r.host = pid;
    r.emptyAt = 0;
    if (r.pub && !r.game) {
      if (r.seats.every((s) => s)) {
        this.info();
        this.begin();
        return true;
      }
      r.deadline ||= this.now() + QUICK;
    }
    this.info();
    if (r.game) {
      this.wake();
      if (r.deadline && r.game.turn === i) r.deadline = Math.max(r.deadline, this.now() + 12e3);
      this.sync(i);
    }
    return true;
  }
  sync(i, no = false) {
    this.out.push([i, { t: "sync", q: this.r.q ?? 0, no, v: viewFor(this.r.game, i), left: Math.max(0, this.r.deadline - this.now()) }]);
  }
  /** The line broke. The chair stays theirs. */
  drop(pid) {
    const s = this.r.seats[this.seatOf(pid)];
    if (!s) return;
    s.on = false;
    this.after();
  }
  leave(pid) {
    const i = this.seatOf(pid);
    if (i < 0) return;
    this.sit(i, null);
    this.after();
  }
  after() {
    const r = this.r, left = r.seats.find((s) => s?.on);
    if (!left) {
      r.emptyAt = this.now();
      r.deadline = 0;
      return;
    }
    if (!r.seats[this.seatOf(r.host)]?.on) r.host = left.pid;
    this.info();
    if (!r.game) return;
    if (!this.active()) {
      r.deadline = 0;
      return;
    }
    if (r.game.phase === "roundEnd" || r.game.phase === "gameEnd") return this.count();
    if (!r.seats[r.game.turn]) this.run([]);
    else if (!r.seats[r.game.turn].on) r.deadline = Math.min(r.deadline || Infinity, this.now() + GONE);
  }
  move(pid, to) {
    const i = this.seatOf(pid), r = this.r;
    if (i < 0 || r.game || r.pub || !(to in r.seats) || r.seats[to]) return;
    const s = r.seats[i];
    this.sit(i, null);
    this.sit(to, s);
    this.info();
  }
  setup(pid, c) {
    const r = this.r;
    if (r.game || r.pub || pid !== r.host || !c) return;
    if ([31, 52, 104].includes(c.target)) r.cfg.target = c.target;
    if ([5, 6, 7].includes(c.minBid)) r.cfg.minBid = c.minBid;
    this.info();
  }
  start(pid) {
    if (!this.r.game && !this.r.pub && pid === this.r.host) this.begin();
  }
  begin() {
    const r = this.r;
    r.game = newGame(this.seed(), r.cfg);
    r.ready = [];
    r.seats.forEach((s) => s && (s.miss = 0));
    this.info();
    this.run([this.step([{ t: "deal", dealer: r.game.dealer }])]);
  }
  say(pid, n) {
    const i = this.seatOf(pid);
    if (i >= 0 && Number.isInteger(n) && n >= 0 && n < 40) this.tell({ t: "say", seat: i, n });
  }
  back(pid) {
    const s = this.r.seats[this.seatOf(pid)];
    if (!s) return;
    const was = s.away;
    s.away = false;
    s.miss = 0;
    if (was) this.info();
    this.wake();
  }
  /** Goes on after a time when nobody was there. */
  wake() {
    const g = this.r.game;
    if (g && !this.r.deadline) g.phase === "roundEnd" || g.phase === "gameEnd" ? this.r.deadline = this.now() + 2e4 : this.run([]);
  }
  act(pid, a, q) {
    const i = this.seatOf(pid), r = this.r, g = r.game;
    if (i < 0 || !g || !a) return;
    const s = r.seats[i];
    if (s.away) this.back(pid);
    const old = q !== void 0 && q !== (r.q ?? 0);
    if (a.t === "next") {
      if (!old && (g.phase === "roundEnd" || g.phase === "gameEnd")) {
        r.ready[i] = true;
        this.count();
      }
      return;
    }
    const ok = !old && (() => {
      try {
        return allowed(g, i, a);
      } catch {
        return false;
      }
    })();
    if (!ok) return this.sync(i, true);
    s.miss = 0;
    this.run([this.step(apply(g, i, a))]);
  }
  count() {
    if (this.r.seats.every((s, i) => !s?.on || s.away || this.r.ready[i])) this.next();
  }
  next() {
    const r = this.r, g = r.game;
    r.ready = [];
    if (g.phase === "gameEnd") return this.begin();
    this.run([this.step(apply(g, 0, { t: "next" }))]);
  }
  step(e) {
    this.r.q = (this.r.q ?? 0) + 1;
    return { e, v: this.r.seats.map((s, i) => s?.on ? viewFor(this.r.game, i) : null) };
  }
  /** Lets the computer players act until it is a person's turn, and tells everybody at once. The phones show it one by one. */
  run(steps) {
    const r = this.r, g = r.game, busy = () => g.phase !== "roundEnd" && g.phase !== "gameEnd";
    for (let k = 0; k < 80 && busy() && this.active() && this.auto(g.turn); k++) steps.push(this.step(apply(g, g.turn, think(viewFor(g, g.turn), 1))));
    const show = steps.reduce((n, s2) => n + s2.e.reduce((m, e) => m + SHOW[e.t], 0), 0) * 1.25, s = r.seats[g.turn];
    const left = !this.active() ? 0 : show + (g.phase === "gameEnd" ? 45e3 : g.phase === "roundEnd" ? 2e4 : s && !s.on ? GONE : g.phase === "play" ? TURN : LONG);
    r.deadline = left && this.now() + left;
    if (!busy()) r.ready = [];
    if (steps.length) r.seats.forEach((x, i) => {
      if (x?.on) this.out.push([i, { t: "ev", s: steps.filter((q) => q.v[i]).map((q) => ({ e: q.e, v: q.v[i] })), left, q: r.q }]);
    });
  }
  /** Called when the clock has run out. */
  tick() {
    const r = this.r, g = r.game;
    if (!r.deadline || this.now() < r.deadline - 50) return;
    if (!g) return r.seats.some((s2) => s2?.on) ? this.begin() : void (r.deadline = 0);
    if (g.phase === "roundEnd") return this.next();
    if (g.phase === "gameEnd") {
      r.game = null;
      r.deadline = r.pub ? this.now() + QUICK : 0;
      r.seats.forEach((s2, i) => {
        if (s2 && !s2.on) this.sit(i, null);
      });
      return this.info();
    }
    const s = r.seats[g.turn];
    if (s) {
      s.miss++;
      if (s.on && s.miss > 1) {
        s.away = true;
        this.info();
      }
    }
    if (!this.active()) {
      r.deadline = 0;
      return;
    }
    this.run([this.step(apply(g, g.turn, think(viewFor(g, g.turn), 1)))]);
  }
};

// server/src/index.ts
var LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
var code = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => LETTERS[b % 24]).join("");
var seed = () => crypto.getRandomValues(new Int32Array(1))[0];
var TableObject = class extends DurableObject {
  room = null;
  alarmAt = 0;
  hits = /* @__PURE__ */ new Map();
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
    ctx.blockConcurrencyWhile(async () => {
      this.room = await ctx.storage.get("room") ?? null;
      this.alarmAt = await ctx.storage.getAlarm() ?? 0;
    });
  }
  /** Opens the table under this code. False when the code is taken. */
  async open(c, pub) {
    if (this.room) return false;
    this.room = { ...newRoom(c, pub), emptyAt: Date.now() };
    await this.save();
    return true;
  }
  async fetch() {
    const { 0: a, 1: b } = new WebSocketPair();
    this.ctx.acceptWebSocket(b);
    return new Response(null, { status: 101, webSocket: a });
  }
  pid = (ws) => ws.deserializeAttachment()?.pid ?? "";
  last = (ws) => Math.max(this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0, ws.deserializeAttachment()?.at ?? 0);
  async use(f) {
    if (!this.room) return;
    const t = new Table(this.room, Date.now, seed);
    f(t);
    const by = new Map(this.ctx.getWebSockets().map((w) => [this.pid(w), w]));
    for (const [i, m] of t.out) {
      const w = by.get(this.room.seats[i]?.pid ?? "-");
      try {
        w?.send(JSON.stringify(m));
      } catch {
      }
    }
    await this.save();
  }
  async save() {
    const r = this.room, at = r.deadline || (r.emptyAt ? r.emptyAt + KEEP : 0);
    await this.ctx.storage.put("room", r);
    if (at && (!this.alarmAt || this.alarmAt > at || this.alarmAt < Date.now())) {
      this.alarmAt = at;
      await this.ctx.storage.setAlarm(at);
    }
  }
  async alarm() {
    this.alarmAt = 0;
    const r = this.room;
    if (!r) return;
    if (r.emptyAt && Date.now() >= r.emptyAt + KEEP - 100) {
      this.room = null;
      await this.ctx.storage.deleteAll();
      return;
    }
    await this.use((t) => {
      for (const w of this.ctx.getWebSockets()) {
        const p = this.pid(w);
        if (p && Date.now() - this.last(w) > 35e3) {
          w.serializeAttachment({});
          try {
            w.close(4002, "silent");
          } catch {
          }
          t.drop(p);
        }
      }
      t.tick();
    });
  }
  async webSocketMessage(ws, raw) {
    if (typeof raw !== "string" || raw.length > 600) return;
    const now = Date.now(), h = this.hits.get(ws) ?? [now, 0];
    if (now - h[0] > 5e3) {
      h[0] = now;
      h[1] = 0;
    }
    this.hits.set(ws, h);
    if (++h[1] > 40) return ws.close(4008, "slow down");
    let m;
    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }
    if (!m || typeof m !== "object") return;
    if (m.t === "hi") {
      if (!this.room) return ws.close(4404, "no table");
      if (typeof m.id !== "string" || !/^[\w-]{16,40}$/.test(m.id)) return ws.close(4400, "bad id");
      for (const o of this.ctx.getWebSockets()) if (o !== ws && this.pid(o) === m.id) {
        o.serializeAttachment({});
        o.close(4001, "elsewhere");
      }
      ws.serializeAttachment({ pid: m.id, at: now });
      let ok = true;
      await this.use((t) => {
        ok = t.join(m.id, m.name, m.ava);
      });
      if (!ok) {
        ws.serializeAttachment({});
        ws.close(4409, "full");
      }
      return;
    }
    const p = this.pid(ws);
    if (!p) return;
    if (m.t === "net") {
      const seat = this.room?.seats.findIndex((s) => s?.pid === p) ?? -1, q = Math.min(3, Math.max(0, m.q | 0));
      if (seat < 0) return;
      for (const o of this.ctx.getWebSockets()) if (o !== ws && this.pid(o)) try {
        o.send(JSON.stringify({ t: "net", seat, q }));
      } catch {
      }
      return;
    }
    await this.use((t) => {
      if (m.t === "act") t.act(p, m.a, m.q);
      else if (m.t === "next") t.act(p, { t: "next" }, m.q);
      else if (m.t === "seat") t.move(p, m.to);
      else if (m.t === "cfg") t.setup(p, m.c);
      else if (m.t === "start") t.start(p);
      else if (m.t === "say") t.say(p, m.n);
      else if (m.t === "back") t.back(p);
      else if (m.t === "leave") {
        t.leave(p);
        ws.serializeAttachment({});
      }
    });
    if (m.t !== "leave" && m.t !== "say") try {
      ws.send('{"t":"ok"}');
    } catch {
    }
    if (m.t === "leave") ws.close(1e3, "bye");
  }
  async webSocketClose(ws) {
    this.hits.delete(ws);
    const p = this.pid(ws);
    if (p) {
      ws.serializeAttachment({});
      await this.use((t) => t.drop(p));
    }
    try {
      ws.close();
    } catch {
    }
  }
  async webSocketError(ws) {
    await this.webSocketClose(ws);
  }
};
var LobbyObject = class extends DurableObject {
  async quick(not) {
    const o = await this.ctx.storage.get("open");
    if (o && o.code !== not && o.n < 4 && Date.now() < o.until) {
      o.n++;
      await this.ctx.storage.put("open", o);
      return o.code;
    }
    const c = await openTable(this.env, true);
    await this.ctx.storage.put("open", { code: c, n: 1, until: Date.now() + 5 * 6e4 });
    return c;
  }
};
async function openTable(env, pub) {
  for (; ; ) {
    const c = code();
    if (await env.TABLE.get(env.TABLE.idFromName(c), { locationHint: "weur" }).open(c, pub)) return c;
  }
}
var index_default = {
  async fetch(req, env) {
    const u = new URL(req.url), o = req.headers.get("Origin") ?? "", ok = (env.ORIGINS ?? "").split(",").includes(o) || /^(https?|capacitor):\/\/localhost(:\d+)?$/.test(o), cors = { "Access-Control-Allow-Origin": ok ? o : "null", "Access-Control-Allow-Methods": "POST", Vary: "Origin" };
    if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    if (u.pathname === "/" || u.pathname === "/health") return new Response("Qafoon server is up.");
    if (!ok) return new Response("not here", { status: 403 });
    if (req.method === "POST" && u.pathname === "/new") return Response.json({ code: await openTable(env, false) }, { headers: cors });
    if (req.method === "POST" && u.pathname === "/quick") return Response.json({ code: await env.LOBBY.get(env.LOBBY.idFromName("one")).quick(u.searchParams.get("not") ?? "") }, { headers: cors });
    const m = u.pathname.match(/^\/table\/([A-Z]{5})$/);
    if (m && req.headers.get("Upgrade") === "websocket") return env.TABLE.get(env.TABLE.idFromName(m[1])).fetch(req);
    return new Response("nothing here", { status: 404, headers: cors });
  }
};
export {
  LobbyObject,
  TableObject,
  index_default as default
};
