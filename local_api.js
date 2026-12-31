/*
 * CipherMind — GitHub Pages Static API Adapter
 * Mirrors the Python FastAPI endpoints (/api/*) in the browser using the exact
 * same dataset.json so the GitHub Pages deployment works with zero backend.
 * Full Python server code lives on the `main` branch.
 */
(function () {
  const CURRENT_YEAR = 2026;
  const REAL_FETCH = window.fetch.bind(window);
  let dataPromise = null;
  let DATA = null;
  const SESSIONS = new Map();
  const LAST_BY_POOL = new Map();

  function loadData() {
    if (!dataPromise) {
      dataPromise = REAL_FETCH("./dataset.json")
        .then(r => {
          if (!r.ok) throw new Error("Failed to load dataset.json");
          return r.json();
        })
        .then(d => { DATA = d; return d; });
    }
    return dataPromise;
  }

  function normalize(str) {
    return (str || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^\w\s'-]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  const PRESETS = {
    alive: p => !!p.facts.alive,
    male: p => !!p.facts.male,
    female: p => !!p.facts.female,
    married: p => !!p.facts.married,
    older60: p => !!p.facts.olderThan60,
    younger40: p => !!p.facts.youngerThan40,
    indian: p => !!p.facts.indian,
    southIndian: p => !!p.facts.southIndian,
    tamil: p => !!p.facts.tamil,
    american: p => !!p.facts.american,
    european: p => !!p.facts.european,
    asian: p => !!p.facts.asian,
    british: p => !!p.facts.british,
    bornAfter1970: p => !!p.facts.bornAfter1970,
    bornAfter1950: p => !!p.facts.bornAfter1950,
    bornAfter1980: p => !!p.facts.bornAfter1980,
    bornBefore1900: p => !!p.facts.bornBefore1900,
    livedPast70: p => !!p.facts.livedPast70,
    entertainment: p => !!p.facts.entertainment,
    actor: p => !!p.facts.actor,
    musician: p => !!p.facts.musician,
    athlete: p => !!p.facts.athlete,
    cricketer: p => !!p.facts.cricketer,
    footballer: p => !!p.facts.footballer,
    scientist: p => !!p.facts.scientist,
    tech: p => !!p.facts.tech,
    business: p => !!p.facts.business,
    leader: p => !!p.facts.leader,
    author: p => !!p.facts.author,
    activist: p => !!p.facts.activist,
    hollywood: p => !!p.facts.hollywood,
    bollywood: p => !!p.facts.bollywood,
    kollywood: p => !!p.facts.kollywood,
    space: p => !!p.facts.space,
    nobel: p => !!p.facts.nobelWinner,
    oscar: p => !!p.facts.oscarWinner,
    grammy: p => !!p.facts.grammyWinner,
    bharatRatna: p => !!p.facts.bharatRatna,
    padma: p => !!p.facts.padmaAward,
    olympian: p => !!p.facts.olympicMedalist,
    worldCup: p => !!p.facts.worldCupWinner,
    billionaire: p => !!p.facts.billionaire,
    presidentOrPM: p => !!p.facts.presidentOrPM,
    hasBiopic: p => !!p.facts.hasBiopic
  };

  const STOPWORDS = new Set([
    "this", "that", "person", "they", "them", "their", "have", "does", "did",
    "was", "were", "are", "from", "with", "about", "famous", "known", "ever",
    "real", "character", "guess", "some", "very", "much", "like", "your",
    "name", "play", "work", "been", "also", "who", "what", "when", "where",
    "the", "for", "and", "has", "won", "win", "born", "make", "made"
  ]);

  const RULES = [
    ["dead", "Deceased?", /\b(dead|deceased|passed away|no more|died|not alive|irandh\w*|setthu|death)\b/, p => !p.facts.alive],
    ["alive", "Alive?", /\b(alive|living|still alive|uyiroda|uyir|active today|lives today)\b/, p => !!p.facts.alive],
    ["female", "Female?", /\b(female|woman|women|girl|lady|actress|ponnu|ponna|pengal|mahila)\b/, p => !!p.facts.female],
    ["male", "Male?", /\b(male|man|men|boy|guy|gentleman|paiyan|paiyana|aan|aangal)\b/, p => !!p.facts.male],
    ["tamil", "Tamil connection?", /\b(tamil|tamilan|tamil nadu|chennai|madras|kollywood|madurai|rameswaram|coimbatore|trichy)\b/, p => !!p.facts.tamil],
    ["southIndian", "South Indian?", /\b(south india|south indian|karnataka|bengaluru|hyderabad|telugu|malayalam|kerala|kannada)\b/, p => !!p.facts.southIndian],
    ["indian", "Indian?", /\b(indian|india|bharat|desi|mumbai|delhi|kolkata|bollywood)\b/, p => !!p.facts.indian],
    ["american", "American?", /\b(american|usa|united states|hollywood|california|new york|chicago|texas|us citizen)\b/, p => !!p.facts.american],
    ["british", "British?", /\b(british|uk|united kingdom|england|english|london|cambridge|oxford|scotland)\b/, p => !!p.facts.british],
    ["european", "European?", /\b(european|europe|germany|german|france|french|italy|italian|switzerland|swiss|portugal|portuguese|serbia|serbian|poland|polish)\b/, p => !!p.facts.european],
    ["asian", "Asian?", /\b(asian|asia|china|chinese|hong kong|pakistan|pakistani|japan|japanese|korea|korean)\b/, p => !!p.facts.asian],
    ["african", "African?", /\b(african|africa|south africa|kenya|nigeria|egypt)\b/, p => !!p.facts.african],
    ["southAmerican", "South American?", /\b(south america|argentina|argentine|brazil|brazilian|latin america)\b/, p => !!p.facts.southAmerican],
    ["cricketer", "Cricketer?", /\b(cricket|cricketer|ipl|batsman|batter|bowler|wicket|csk|rcb|test match|odi)\b/, p => !!p.facts.cricketer],
    ["footballer", "Footballer?", /\b(football|footballer|soccer|fifa|ballon|goal|barcelona|real madrid|striker)\b/, p => !!p.facts.footballer],
    ["tennisPlayer", "Tennis player?", /\b(tennis|wimbledon|grand slam|racket|federer|djokovic|serena)\b/, p => !!p.facts.tennisPlayer],
    ["chessPlayer", "Chess player?", /\b(chess|grandmaster|checkmate|board game)\b/, p => !!p.facts.chessPlayer],
    ["badminton", "Badminton player?", /\b(badminton|shuttle)\b/, p => p.domains.map(d => d.toLowerCase()).includes("badminton")],
    ["boxer", "Boxer?", /\b(boxer|boxing|heavyweight|punch)\b/, p => p.domains.map(d => d.toLowerCase()).includes("boxing")],
    ["martialArts", "Martial artist?", /\b(martial art|kung fu|karate|stunt|fighter)\b/, p => p.tags.some(t => /kung fu|martial arts|boxer/.test(t))],
    ["captain", "Team captain?", /\b(captain|skipper|led the team)\b/, p => !!p.facts.captain],
    ["athlete", "Sportsperson?", /\b(sport|sports|athlete|player|olympic|medal|runner|sprinter|javelin|vilayatu|athl\w*)\b/, p => !!p.facts.athlete],
    ["nobel", "Nobel laureate?", /\b(nobel|nobel prize|nobel peace|laureate)\b/, p => !!p.facts.nobelWinner],
    ["oscar", "Oscar winner?", /\b(oscar|academy award)\b/, p => !!p.facts.oscarWinner],
    ["grammy", "Grammy winner?", /\b(grammy|grammys)\b/, p => !!p.facts.grammyWinner],
    ["bharatRatna", "Bharat Ratna?", /\b(bharat ratna)\b/, p => !!p.facts.bharatRatna],
    ["padma", "Padma Awardee?", /\b(padma|padma shri|padma bhushan|padma vibhushan)\b/, p => !!p.facts.padmaAward],
    ["worldCup", "World Cup winner?", /\b(world cup)\b/, p => !!p.facts.worldCupWinner],
    ["olympian", "Olympic medalist?", /\b(olympic|olympics|olympian)\b/, p => !!p.facts.olympicMedalist],
    ["ballonDor", "Ballon d'Or winner?", /\b(ballon)\b/, p => !!p.facts.ballonDor],
    ["royal", "Royal / Knighted?", /\b(royal|monarch|crown|knight|palace|queen)\b/, p => !!p.facts.knightOrRoyal],
    ["kollywood", "Kollywood?", /\b(kollywood|tamil movie|tamil film|tamil cinema)\b/, p => !!p.facts.kollywood],
    ["bollywood", "Bollywood?", /\b(bollywood|hindi movie|hindi film|hindi cinema)\b/, p => !!p.facts.bollywood],
    ["hollywood", "Hollywood?", /\b(hollywood|american movie|english movie)\b/, p => !!p.facts.hollywood],
    ["composer", "Music composer?", /\b(composer|music director|soundtrack|score|bgm|piano|keyboard|symphony)\b/, p => !!p.facts.composer],
    ["singer", "Singer?", /\b(singer|sing|song|songs|vocal|playback|paattu|padakar|melody|pop star|rock star)\b/, p => !!p.facts.singer],
    ["musician", "Musician?", /\b(music|musician|band|concert|guitar|isaignani|album|tour)\b/, p => !!p.facts.musician],
    ["filmmaker", "Film director?", /\b(director|filmmaker|directed|producer)\b/, p => !!p.facts.filmmaker],
    ["actor", "Actor?", /\b(actor|acting|hero|heroine|superstar|cinema|film|movie|movies|nadigar|padam|theatre)\b/, p => !!p.facts.actor],
    ["entertainment", "Entertainment?", /\b(entertainment|celebrity|showbiz|media|talk show|tv|television)\b/, p => !!p.facts.entertainment],
    ["space", "Space / Rockets?", /\b(space|rocket|astronaut|nasa|isro|mars|moon|missile|aerospace)\b/, p => !!p.facts.space],
    ["physics", "Physicist?", /\b(physics|physicist|relativity|gravity|quantum|light|black hole|electricity)\b/, p => !!p.facts.physics],
    ["math", "Mathematician?", /\b(math|maths|mathematician|mathematics|calculus|theorem|numbers)\b/, p => !!p.facts.math],
    ["inventor", "Inventor?", /\b(inventor|invented|invention|patent)\b/, p => !!p.facts.inventor],
    ["scientist", "Scientist?", /\b(scientist|science|chemist|chemistry|research|lab|genius|engineer|engineering)\b/, p => !!p.facts.scientist],
    ["billionaire", "Billionaire?", /\b(billionaire|richest|super rich|billion)\b/, p => !!p.facts.billionaire],
    ["founderOrCEO", "Founder / CEO?", /\b(ceo|founder|co-founder|cofounder|started a company|chairman|owns a company)\b/, p => !!p.facts.founderOrCEO],
    ["tech", "Tech industry?", /\b(tech|technology|software|computer|app|apple|google|microsoft|facebook|meta|amazon|ai|internet|social media|phone|iphone)\b/, p => !!p.facts.tech],
    ["business", "Business leader?", /\b(business|entrepreneur|industrialist|company|corporate|brand|tycoon|tata|infosys)\b/, p => !!p.facts.business],
    ["presidentOrPM", "President / PM?", /\b(president|prime minister|\bpm\b|head of state|white house)\b/, p => !!p.facts.presidentOrPM],
    ["leader", "Politician / Leader?", /\b(politician|politics|political|minister|mp|freedom fighter|independence|revolution|leader|arasil|arasiyal)\b/, p => !!p.facts.leader],
    ["activist", "Activist / Humanitarian?", /\b(activist|activism|humanitarian|charity|rights|peace|philanthropist|ngo|education|nonviolence|saint|nun)\b/, p => !!p.facts.activist],
    ["author", "Author / Poet?", /\b(author|writer|book|books|novel|poet|poetry|playwright|literature|wrote|play)\b/, p => !!p.facts.author],
    ["artist", "Painter / Visual artist?", /\b(painter|painting|mona lisa|renaissance|art|artist)\b/, p => !!p.facts.artist],
    ["married", "Married?", /\b(married|marriage|wife|husband|spouse|wedding|kalyanam)\b/, p => !!p.facts.married],
    ["hasChildren", "Has children?", /\b(children|kids|child|son|daughter|parent|kuzhandhai)\b/, p => !!p.facts.hasChildren],
    ["hasBiopic", "Has a biopic?", /\b(biopic|movie about|film about)\b/, p => !!p.facts.hasBiopic],
    ["livedInUSA", "Lived in the USA?", /\b(lived in (the )?us|lived in america|moved to (the )?us|works in america)\b/, p => !!p.facts.livedInUSA],
    ["childProdigy", "Famous from youth?", /\b(child prodigy|young age|teenager|kid star|started young|childhood)\b/, p => !!p.facts.famousForChildhoodTalent],
    ["died21st", "Died in 21st century?", /\b(died in 21st|died after 2000|died recently)\b/, p => !!p.facts.diedIn21stCentury],
    ["born20th", "Born in 20th century?", /\b(20th century|1900s)\b/, p => !!p.facts.bornIn20thCentury],
    ["bornBefore1900", "Born before 1900?", /\b(19th century|1800s|1700s|1600s|1500s|historical|ancient|olden)\b/, p => !!p.facts.bornBefore1900],
    ["multipleLanguages", "Multilingual?", /\b(multiple languages|multilingual|many languages|bilingual|polyglot)\b/, p => !!p.facts.multipleLanguages],
    ["glasses", "Famous for glasses?", /\b(glasses|spectacles|eyewear)\b/, p => p.tags.includes("glasses")],
    ["beard", "Famous for beard/mustache?", /\b(beard|mustache|moustache)\b/, p => p.tags.includes("beard") || p.tags.includes("mustache")],
    ["turban", "Wears a turban?", /\b(turban|sikh|pagdi)\b/, p => p.tags.includes("turban")]
  ];

  function getPool(type) {
    if (type === "indian") return DATA.people.filter(p => p.isIndian);
    if (type === "global") return DATA.people.filter(p => !p.isIndian);
    return [...DATA.people];
  }

  function poolLabel(type) {
    return type === "indian" ? "INDIAN & TAMIL" : type === "global" ? "GLOBAL LEGENDS" : "ALL ICONS";
  }

  function rankQuestions(remaining, askedIds, category = "Smart", limit = 12) {
    const target = (category === "Smart" || category === "All") ? null : category;
    const cands = DATA.questions.filter(q => !askedIds.has(q.id) && (!target || q.category === target));
    const total = remaining.length;
    if (total <= 1) return cands.slice(0, limit).map(q => ({ ...q, yesCount: 0, noCount: 0, score: 0 }));
    return cands.map(q => {
      const fn = PRESETS[q.id];
      const yesCount = remaining.reduce((acc, p) => acc + (fn(p) ? 1 : 0), 0);
      const noCount = total - yesCount;
      const balance = 1 - Math.abs(0.5 - yesCount / total) * 2;
      const useful = yesCount > 0 && noCount > 0 ? 1 : 0;
      return { ...q, yesCount, noCount, score: Number((useful * (1 + balance)).toFixed(4)) };
    }).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)).slice(0, limit);
  }

  function suggestionObjs(ids) {
    return ids.map(id => DATA.questions.find(q => q.id === id)).filter(Boolean);
  }

  function evalFreeText(person, raw) {
    const q = normalize(raw);
    if (!q) return { ok: false, reason: "Type a Yes/No question first, or pick one below.", suggestions: suggestionObjs(["alive", "male", "indian"]) };
    if (/\b(male|man|boy|guy)\s+or\s+(female|woman|girl|lady)\b|\b(female|woman|girl)\s+or\s+(male|man|boy)\b|\bponna\s+paiyana\b|\bpaiyana\s+ponna\b/.test(q)) {
      return { ok: false, reason: "I can only reply YES or NO! Try asking one side at a time.", suggestions: suggestionObjs(["male", "female"]) };
    }
    if (/\b(alive|living)\s+or\s+(dead|deceased|passed)\b|\b(dead|deceased)\s+or\s+(alive|living)\b|\buyiroda\s+illa\b/.test(q)) {
      return { ok: false, reason: "I can only answer YES or NO! Rephrase it like this:", suggestions: suggestionObjs(["alive"]) };
    }
    if (/^(what|who|where|when|why|how many|how old|which)\b/.test(q) && !["is", "are", "was", "were", "did", "does", "do", "has", "have"].includes(q.split(" ")[0])) {
      return { ok: false, reason: "I can only reply YES or NO — ask a true/false question instead!", suggestions: suggestionObjs(["alive", "male", "indian", "entertainment"]) };
    }

    const displayText = raw.trim().endsWith("?") ? raw.trim() : `${raw.trim()}?`;
    const bornAfter = q.match(/(?:born|birth|porandh\w*)\s+(?:after|later than|since|above|>)\s*(\d{4})/);
    if (bornAfter) {
      const y = parseInt(bornAfter[1], 10);
      const fn = p => p.bornYear > y;
      return { ok: true, answer: fn(person), label: `Born after ${y}?`, displayText, ruleId: `born_after_${y}`, test: fn };
    }
    const bornBefore = q.match(/(?:born|birth|porandh\w*)\s+(?:before|earlier than|prior to|under|<)\s*(\d{4})/);
    if (bornBefore) {
      const y = parseInt(bornBefore[1], 10);
      const fn = p => p.bornYear < y;
      return { ok: true, answer: fn(person), label: `Born before ${y}?`, displayText, ruleId: `born_before_${y}`, test: fn };
    }
    const dec = q.match(/(?:born in|from)\s+(?:the\s+)?(1[4-9]\d0|20\d0)s?\b/) || q.match(/\b(80s|90s|70s|60s|50s|40s)\b/);
    if (dec) {
      const d = dec[1].length === 3 ? 1900 + parseInt(dec[1], 10) : parseInt(dec[1], 10);
      const fn = p => p.bornYear >= d && p.bornYear <= d + 9;
      return { ok: true, answer: fn(person), label: `Born in ${d}s?`, displayText, ruleId: `born_decade_${d}`, test: fn };
    }
    const older = q.match(/(?:older than|above|over|age\s*>\s*)(\d{2})\b/);
    if (older && /age|old|vayasu|older|over|above/.test(q)) {
      const a = parseInt(older[1], 10);
      const fn = p => p.ageOrLifespan > a;
      return { ok: true, answer: fn(person), label: `Over age ${a}?`, displayText, ruleId: `older_than_${a}`, test: fn };
    }
    const younger = q.match(/(?:younger than|under|below|less than)\s*(\d{2})\b/);
    if (younger) {
      const a = parseInt(younger[1], 10);
      const fn = p => p.alive && (CURRENT_YEAR - p.bornYear) < a;
      return { ok: true, answer: fn(person), label: `Under age ${a}?`, displayText, ruleId: `younger_than_${a}`, test: fn };
    }

    const negated = /\b(isnt|isn't|not|never|dont|don't|doesnt|doesn't|didnt|didn't)\b/.test(q) && !/\b(not alive|no more)\b/.test(q);
    for (const [id, label, re, fn] of RULES) {
      if (re.test(q)) {
        const eff = negated ? (p => !fn(p)) : fn;
        return { ok: true, answer: !!eff(person), label: negated ? `Not ${label}` : label, displayText, ruleId: negated ? `not_${id}` : id, test: eff };
      }
    }

    const tokens = q.split(" ").filter(w => w.length >= 3 && !STOPWORDS.has(w));
    const tok = tokens.find(t => DATA.people.some(p => p.tags.some(tg => tg === t || tg.includes(t)) || p.nationality.toLowerCase() === t || p.field.toLowerCase().includes(t)));
    if (tok) {
      const baseFn = p => p.tags.some(tg => tg === tok || tg.includes(tok)) || p.nationality.toLowerCase().includes(tok) || p.field.toLowerCase().includes(tok) || p.summary.toLowerCase().includes(tok);
      const eff = negated ? (p => !baseFn(p)) : baseFn;
      return { ok: true, answer: !!eff(person), label: `Related to "${tok}"?`, displayText, ruleId: `tag_${tok}`, test: eff };
    }

    return { ok: false, reason: "I couldn't verify that trait from the dataset — no question was used! Try a clearer Yes/No question or tap a suggested clue below.", suggestions: suggestionObjs(["alive", "male", "indian", "entertainment", "athlete", "scientist"]) };
  }

  function lev(a, b) {
    const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
    for (let i = 0; i <= a.length; i++) dp[i][0] = i;
    for (let j = 0; j <= b.length; j++) dp[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) {
        dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
    }
    return dp[a.length][b.length];
  }

  function isGuessCorrect(secret, raw) {
    const g = normalize(raw);
    if (g.length < 2) return false;
    const cands = [secret.name, ...(secret.aliases || [])].map(normalize);
    for (const c of cands) {
      if (g === c) return true;
      const parts = c.split(" ").filter(w => w.length >= 4);
      if (parts.includes(g)) return true;
      const maxDist = c.length >= 10 ? 2 : c.length >= 5 ? 1 : 0;
      if (maxDist > 0 && lev(g, c) <= maxDist) return true;
      if (parts.some(w => lev(g, w) <= 1 && w.length >= 5)) return true;
    }
    return false;
  }

  function snapshot(s, category = "Smart") {
    const used = s.askedLog.length;
    const yesCount = s.askedLog.filter(x => x.answer).length;
    return {
      sessionId: s.id,
      poolType: s.poolType,
      poolLabel: poolLabel(s.poolType),
      questionLimit: s.questionLimit,
      showHints: s.showHints,
      questionsUsed: used,
      questionsLeft: Math.max(0, s.questionLimit - used),
      yesCount,
      noCount: used - yesCount,
      poolTotal: s.activePool.length,
      candidatesLeft: s.remainingPool.length,
      askedLog: s.askedLog,
      wrongGuesses: s.wrongGuesses,
      gameOver: s.gameOver,
      won: s.won,
      smartQuestions: rankQuestions(s.remainingPool, s.askedRuleIds, category, category === "Smart" ? 10 : 14)
    };
  }

  function publicReveal(p) {
    return {
      id: p.id, name: p.name, summary: p.summary, bornYear: p.bornYear, diedYear: p.diedYear,
      alive: p.alive, era: p.era, gender: p.gender, nationality: p.nationality, region: p.region,
      field: p.field, awards: p.awards, initials: p.initials, accent: p.accent,
      wikiTitle: p.wikiTitle, wikiUrl: p.wikiUrl, googleUrl: p.googleUrl
    };
  }

  function jsonRes(obj, status = 200) {
    return new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json" } });
  }

  window.fetch = async function (input, init = {}) {
    const urlStr = typeof input === "string" ? input : input.url;
    if (!urlStr.startsWith("/api/")) return REAL_FETCH(input, init);

    await loadData();
    const u = new URL(urlStr, window.location.origin);
    const path = u.pathname;
    const body = init.body ? JSON.parse(init.body) : {};

    if (path === "/api/meta") {
      return jsonRes({
        meta: DATA.meta,
        counts: {
          all: getPool("all").length,
          indian: getPool("indian").length,
          global: getPool("global").length
        },
        totalQuestions: DATA.questions.length
      });
    }

    if (path === "/api/dataset") {
      const q = (u.searchParams.get("search") || "").trim().toLowerCase();
      const f = u.searchParams.get("filter") || "all";
      const items = DATA.people.filter(p => {
        if (f === "alive" && !p.alive) return false;
        if (f === "dead" && p.alive) return false;
        if (f === "indian" && !p.isIndian) return false;
        if (f === "female" && p.gender !== "female") return false;
        if (!q) return true;
        return [p.name, p.field, p.nationality, ...p.awards, ...p.tags].join(" ").toLowerCase().includes(q);
      }).sort((a, b) => a.name.localeCompare(b.name)).map(p => ({
        id: p.id, name: p.name, field: p.field, nationality: p.nationality, era: p.era,
        alive: p.alive, gender: p.gender, googleUrl: p.googleUrl, wikiUrl: p.wikiUrl
      }));
      return jsonRes({ meta: DATA.meta, total: DATA.people.length, count: items.length, items });
    }

    if (path === "/api/game/new") {
      const poolType = ["all", "indian", "global"].includes(body.poolType) ? body.poolType : "all";
      const questionLimit = [7, 10, 15].includes(body.questionLimit) ? body.questionLimit : 10;
      const activePool = getPool(poolType);
      const prev = LAST_BY_POOL.get(poolType);
      const choices = activePool.filter(p => p.id !== prev);
      const pickPool = choices.length ? choices : activePool;
      const secret = pickPool[Math.floor(Math.random() * pickPool.length)];
      LAST_BY_POOL.set(poolType, secret.id);
      const id = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      const s = {
        id, poolType, questionLimit, showHints: !!body.showHints,
        activePool, remainingPool: [...activePool], secret,
        askedLog: [], askedRuleIds: new Set(), wrongGuesses: [], gameOver: false, won: false
      };
      SESSIONS.set(id, s);
      return jsonRes(snapshot(s, "Smart"));
    }

    if (path === "/api/game/questions") {
      const s = SESSIONS.get(u.searchParams.get("sessionId"));
      if (!s) return jsonRes({ detail: "Session not found" }, 404);
      const cat = u.searchParams.get("category") || "Smart";
      return jsonRes({ smartQuestions: rankQuestions(s.remainingPool, s.askedRuleIds, cat, cat === "Smart" ? 10 : 14) });
    }

    if (path === "/api/game/ask") {
      const s = SESSIONS.get(body.sessionId);
      if (!s) return jsonRes({ detail: "Session not found" }, 404);
      if (s.askedLog.length >= s.questionLimit) {
        return jsonRes({ ok: false, reason: "You've used all your questions! Make your final guess below.", suggestions: [], state: snapshot(s, body.category || "Smart") });
      }
      let res;
      if (body.questionId) {
        const qObj = DATA.questions.find(q => q.id === body.questionId);
        const fn = PRESETS[body.questionId];
        if (!qObj || !fn) return jsonRes({ detail: "Unknown question" }, 400);
        if (s.askedRuleIds.has(body.questionId)) return jsonRes({ ok: false, reason: "You already asked that question!", suggestions: [], state: snapshot(s, body.category || "Smart") });
        res = { ok: true, answer: !!fn(s.secret), label: qObj.short, displayText: qObj.text, ruleId: qObj.id, test: fn };
      } else {
        res = evalFreeText(s.secret, body.text || "");
      }
      if (!res.ok) {
        return jsonRes({ ok: false, reason: res.reason, suggestions: (res.suggestions || []).filter(q => !s.askedRuleIds.has(q.id)).slice(0, 4), state: snapshot(s, body.category || "Smart") });
      }
      const entry = { index: s.askedLog.length + 1, text: res.displayText, label: res.label, answer: !!res.answer, ruleId: res.ruleId };
      s.askedLog.push(entry);
      if (res.ruleId) s.askedRuleIds.add(res.ruleId);
      s.remainingPool = s.remainingPool.filter(p => !!res.test(p) === entry.answer);
      return jsonRes({ ok: true, entry, answerText: entry.answer ? "YES" : "NO", state: snapshot(s, body.category || "Smart") });
    }

    if (path === "/api/game/autocomplete") {
      const s = SESSIONS.get(body.sessionId);
      if (!s || s.gameOver) return jsonRes({ suggestions: [] });
      const q = normalize(body.query);
      if (!q) return jsonRes({ suggestions: [] });
      const ranked = s.activePool.map(p => {
        const n = normalize(p.name);
        const aliasHit = (p.aliases || []).some(a => normalize(a).includes(q));
        const rank = n.startsWith(q) ? 0 : n.split(" ").some(w => w.startsWith(q)) ? 1 : n.includes(q) ? 2 : aliasHit ? 3 : 99;
        return { p, rank };
      }).filter(x => x.rank < 99).sort((a, b) => a.rank - b.rank || a.p.name.localeCompare(b.p.name)).slice(0, 6);
      return jsonRes({ suggestions: ranked.map(x => ({ id: x.p.id, name: x.p.name, field: x.p.field })) });
    }

    if (path === "/api/game/guess") {
      const s = SESSIONS.get(body.sessionId);
      const raw = (body.guess || "").trim();
      if (!s || !raw || s.gameOver) return jsonRes({ detail: "Invalid guess" }, 400);
      if (isGuessCorrect(s.secret, raw)) {
        s.gameOver = true; s.won = true;
        return jsonRes({ correct: true, gameOver: true, won: true, subtitle: `You guessed it in ${s.askedLog.length} of ${s.questionLimit} questions!`, reveal: publicReveal(s.secret), state: snapshot(s) });
      }
      s.wrongGuesses.push(raw);
      const outOfQs = s.askedLog.length >= s.questionLimit;
      if (outOfQs && s.wrongGuesses.length >= 2) {
        s.gameOver = true; s.won = false;
        return jsonRes({ correct: false, gameOver: true, won: false, subtitle: `So close! "${raw}" was not the right match.`, reveal: publicReveal(s.secret), state: snapshot(s) });
      }
      return jsonRes({ correct: false, gameOver: false, won: false, feedback: outOfQs ? `Not ${raw} — you get 1 more final guess!` : `Nope, not ${raw}. Keep asking clues!`, state: snapshot(s) });
    }

    if (path === "/api/game/reveal") {
      const s = SESSIONS.get(body.sessionId);
      if (!s) return jsonRes({ detail: "Session not found" }, 404);
      s.gameOver = true; s.won = false;
      return jsonRes({ gameOver: true, won: false, subtitle: `You revealed the answer after ${s.askedLog.length} questions.`, reveal: publicReveal(s.secret), state: snapshot(s) });
    }

    if (path.startsWith("/api/game/portrait/")) {
      const sid = decodeURIComponent(path.split("/").pop());
      const s = SESSIONS.get(sid);
      if (!s || !s.gameOver) return jsonRes({ imageUrl: null }, 403);
      try {
        const r = await REAL_FETCH(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(s.secret.wikiTitle)}`);
        if (!r.ok) return jsonRes({ imageUrl: null });
        const d = await r.json();
        return jsonRes({ imageUrl: d?.thumbnail?.source || d?.originalimage?.source || null });
      } catch (_) {
        return jsonRes({ imageUrl: null });
      }
    }

    return jsonRes({ detail: "Unknown API route" }, 404);
  };
})();
