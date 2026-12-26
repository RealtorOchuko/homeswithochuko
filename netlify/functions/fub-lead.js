// Sends website form leads straight into Follow Up Boss.
// The site posts here after Formspree has accepted the form, so Formspree
// email notifications keep working exactly as before.
//
// Setup (one time, in Netlify):
//   Site configuration > Environment variables > Add a variable
//   Key: FUB_API_KEY   Value: your Follow Up Boss API key (Admin > API)
//
// Each form becomes a "Seller Inquiry" or "General Inquiry" event, which is the
// way Follow Up Boss asks custom websites to send leads. The tags below start
// the matching automation:
//   seller-guide -> also starts the "Seller Lead Drip" action plan (see ACTION_PLANS)
//   home-value   -> "Seller Nurture – Home Value"

const ALLOWED_ORIGINS = [/^https:\/\/(www\.)?homeswithochuko\.com$/, /^https:\/\/[a-z0-9-]+\.netlify\.app$/];
const SITE = "homeswithochuko.com";

const clean = (v, max = 1000) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function kindOf(p) {
  const intent = clean(p.intent).toLowerCase();
  if (intent === "home valuation") return "home-value";
  if (intent.startsWith("listing")) return "sell-smart";
  if (intent === "guide" && /preparing to sell/i.test(clean(p.guide))) return "seller-guide";
  return "contact";
}

const KINDS = {
  "seller-guide": { type: "Seller Inquiry", source: `${SITE} - Seller Guide`, tags: ["Seller", "seller-guide", "website"] },
  "home-value":   { type: "Seller Inquiry", source: `${SITE} - Home Value`,   tags: ["Seller", "home-value", "website"] },
  "sell-smart":   { type: "Seller Inquiry", source: `${SITE} - Sell-Smart`,   tags: ["Seller", "sell-smart", "website"] },
  "contact":      { type: "General Inquiry", source: `${SITE} - Contact`,     tags: ["website"] }
};

// Follow Up Boss action plans to start automatically, by lead kind.
// Find a plan's ID in Follow Up Boss (Admin > Action Plans) or ask Claude.
const ACTION_PLANS = {
  "seller-guide": 2 // Seller Lead Drip
};

const auth = (key) => "Basic " + Buffer.from(key + ":").toString("base64");

const LABELS = {
  intent: "Request", guide: "Guide", address: "Address", unit: "Unit", zip: "ZIP",
  property_type: "Property type", sqft: "Approx. sq ft", beds: "Bedrooms", baths: "Bathrooms",
  condition: "Condition", timeline: "Timing", upgrades: "Upgrades / features", notes: "Notes",
  budget: "Price range", areas: "Areas or address", financing: "Financing", message: "Message",
  contact_preference: "Preferred contact", source: "Page"
};

exports.handler = async (event) => {
  const origin = event.headers.origin || event.headers.Origin || "";
  const headers = { "Content-Type": "application/json" };
  if (origin && ALLOWED_ORIGINS.some((re) => re.test(origin))) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers };
  if (event.httpMethod !== "POST") return { statusCode: 405, headers, body: '{"ok":false}' };
  if (origin && !ALLOWED_ORIGINS.some((re) => re.test(origin))) return { statusCode: 403, headers, body: '{"ok":false}' };
  if ((event.body || "").length > 20000) return { statusCode: 413, headers, body: '{"ok":false}' };

  const key = process.env.FUB_API_KEY;
  if (!key) { console.error("FUB_API_KEY is not set"); return { statusCode: 500, headers, body: '{"ok":false}' }; }

  let p;
  try { p = JSON.parse(event.body || "{}"); } catch { return { statusCode: 400, headers, body: '{"ok":false}' }; }
  if (clean(p._gotcha)) return { statusCode: 200, headers, body: '{"ok":true}' }; // spam bot filled the hidden field

  const email = clean(p.email, 200);
  const name = clean(p.name, 120);
  if (!name || !/^\S+@\S+\.\S+$/.test(email)) return { statusCode: 400, headers, body: '{"ok":false}' };

  const kind = kindOf(p);
  const cfg = KINDS[kind];
  const [firstName, ...rest] = name.split(/\s+/);
  const phone = clean(p.phone, 40);

  const tags = [...cfg.tags];
  if (kind === "contact" && clean(p.intent)) tags.push("intent-" + clean(p.intent).toLowerCase().replace(/[^a-z0-9]+/g, "-"));

  const lines = Object.keys(LABELS).map((k) => (clean(p[k]) ? `${LABELS[k]}: ${clean(p[k])}` : "")).filter(Boolean);
  if (p.consent === "yes") lines.push("Consent: agreed on the website form to be contacted by phone, text or email.");

  const body = {
    source: cfg.source,
    system: SITE,
    type: cfg.type,
    message: lines.join("\n"),
    description: `Website form: ${clean(p.intent) || "Contact"}`,
    person: {
      firstName,
      lastName: rest.join(" "),
      emails: [{ value: email }],
      ...(phone ? { phones: [{ value: phone }] } : {}),
      tags
    }
  };

  if ((kind === "home-value" || kind === "sell-smart") && clean(p.address)) {
    body.property = {
      street: [clean(p.address, 200), clean(p.unit, 40)].filter(Boolean).join(" "),
      ...(clean(p.zip, 10) ? { code: clean(p.zip, 10) } : {}),
      ...(clean(p.property_type) ? { type: clean(p.property_type, 60) } : {}),
      ...(clean(p.beds) && /^\d+$/.test(clean(p.beds)) ? { bedrooms: Number(clean(p.beds)) } : {}),
      ...(clean(p.baths) && /^\d+(\.\d)?$/.test(clean(p.baths)) ? { bathrooms: Number(clean(p.baths)) } : {}),
      ...(clean(p.sqft).replace(/[^\d]/g, "") ? { area: Number(clean(p.sqft).replace(/[^\d]/g, "")) } : {})
    };
  }

  try {
    const r = await fetch("https://api.followupboss.com/v1/events", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Basic " + Buffer.from(key + ":").toString("base64"),
        "X-System": "homeswithochuko"
      },
      body: JSON.stringify(body)
    });
    if (!r.ok) {
      console.error("Follow Up Boss returned", r.status, (await r.text()).slice(0, 500));
      return { statusCode: 502, headers, body: '{"ok":false}' };
    }

    // Start the matching action plan. Never blocks or fails the lead.
    const planId = ACTION_PLANS[kind];
    if (planId) {
      try {
        const person = await r.json().catch(() => ({}));
        if (person && person.id) {
          const a = await fetch("https://api.followupboss.com/v1/actionPlansPeople", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: auth(key), "X-System": "homeswithochuko" },
            body: JSON.stringify({ personId: person.id, actionPlanId: planId })
          });
          if (!a.ok) console.error("Could not start action plan", planId, a.status, (await a.text()).slice(0, 300));
        } else {
          console.error("No person id returned; action plan not started");
        }
      } catch (e) {
        console.error("Action plan step failed", e);
      }
    }

    return { statusCode: 200, headers, body: '{"ok":true}' };
  } catch (e) {
    console.error("Could not reach Follow Up Boss", e);
    return { statusCode: 502, headers, body: '{"ok":false}' };
  }
};
