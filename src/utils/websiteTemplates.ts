import type { StudioFile, WebsiteDesignType } from "../types";

const SHARED_SVG_LOGO = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">
  <rect width="64" height="64" rx="14" fill="#04070E" stroke="#22D3EE" stroke-width="2"/>
  <circle cx="32" cy="32" r="18" stroke="#38BDF8" stroke-width="2" stroke-dasharray="10 6"/>
  <path d="M32 18L44 32L32 46L20 32L32 18Z" stroke="#22D3EE" stroke-width="2.5" fill="rgba(34,211,238,0.16)"/>
</svg>`;

const BASE_RESET_CSS = `*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
:root {
  --bg: #030712;
  --surface: #0b1120;
  --border: rgba(34, 211, 238, 0.28);
  --accent: #22d3ee;
  --text: #f8fafc;
  --muted: #94a3b8;
}
body {
  font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
  background: var(--bg);
  color: var(--text);
  line-height: 1.6;
}
.container { max-width: 1080px; margin: 0 auto; padding: 0 20px; }
header.site-nav {
  position: sticky; top: 0; z-index: 20;
  background: rgba(3, 7, 18, 0.92);
  border-bottom: 1px solid var(--border);
  backdrop-filter: blur(8px);
}
.nav-inner { display: flex; align-items: center; justify-content: space-between; height: 64px; gap: 16px; }
.brand { display: flex; align-items: center; gap: 10px; font-weight: 700; color: #fff; text-decoration: none; }
.brand img { width: 32px; height: 32px; border-radius: 8px; }
.nav-links { display: flex; gap: 18px; flex-wrap: wrap; }
.nav-links a { color: var(--muted); text-decoration: none; font-size: 14px; font-weight: 500; }
.nav-links a:hover { color: var(--accent); }
.btn {
  display: inline-flex; align-items: center; justify-content: center;
  padding: 10px 18px; border-radius: 8px; font-weight: 600; font-size: 14px;
  cursor: pointer; border: 1px solid var(--accent); background: var(--accent); color: #020617;
  text-decoration: none; transition: opacity 150ms ease;
}
.btn:hover { opacity: 0.9; }
.btn-outline { background: transparent; color: var(--accent); }
.hero { padding: 56px 0 44px; text-align: center; }
.hero h1 { font-size: clamp(28px, 4vw, 46px); line-height: 1.15; margin-bottom: 14px; }
.hero p { color: var(--muted); max-width: 640px; margin: 0 auto 24px; }
.grid-3 { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 18px; margin-top: 28px; }
.card {
  background: var(--surface); border: 1px solid var(--border);
  border-radius: 12px; padding: 20px; text-align: left;
}
.card h3 { font-size: 18px; margin-bottom: 8px; color: #fff; }
.card p { font-size: 14px; color: var(--muted); }
footer.site-footer {
  margin-top: 48px; padding: 24px 0; border-top: 1px solid var(--border);
  text-align: center; color: var(--muted); font-size: 13px;
}
@media (max-width: 640px) {
  .nav-links { display: none; }
}`;

export function getWebsiteDesignTemplate(designType: WebsiteDesignType): {
  projectName: string;
  files: StudioFile[];
} {
  switch (designType) {
    case "ecommerce":
      return {
        projectName: "nova-tech-store",
        files: [
          {
            path: "index.html",
            language: "html",
            content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Nova Tech Store</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <header class="site-nav">
    <div class="container nav-inner">
      <a href="#top" class="brand">
        <img src="assets/logo.svg" alt="Nova Store" />
        <span>Nova Store</span>
      </a>
      <nav class="nav-links">
        <a href="#catalog">Catalog</a>
        <a href="#deals">Featured</a>
      </nav>
      <button id="cartBtn" class="btn" type="button">Cart (<span id="cartCount">0</span>)</button>
    </div>
  </header>

  <main id="top" class="container">
    <section class="hero">
      <h1>Next-Gen Gear Built for Creators</h1>
      <p>Filter smart devices and add items directly to your interactive cart.</p>
      <div class="filters" role="group" aria-label="Category filter">
        <button class="btn filter-btn" data-cat="all" type="button">All</button>
        <button class="btn btn-outline filter-btn" data-cat="audio" type="button">Audio</button>
        <button class="btn btn-outline filter-btn" data-cat="robotics" type="button">Robotics</button>
      </div>
    </section>

    <section id="catalog" class="grid-3">
      <article class="card product" data-cat="audio">
        <h3>Cyan Studio Buds</h3>
        <p>Spatial audio earbuds with 36-hour battery life.</p>
        <p class="price">$79</p>
        <button class="btn add-cart" data-item="Cyan Studio Buds ($79)" type="button">Add to Cart</button>
      </article>
      <article class="card product" data-cat="robotics">
        <h3>Nano Rover Kit</h3>
        <p>Programmable C++ &amp; Python educational robot chassis.</p>
        <p class="price">$149</p>
        <button class="btn add-cart" data-item="Nano Rover Kit ($149)" type="button">Add to Cart</button>
      </article>
      <article class="card product" data-cat="audio">
        <h3>Holo Desk Mic</h3>
        <p>USB-C condenser microphone with zero-latency monitoring.</p>
        <p class="price">$119</p>
        <button class="btn add-cart" data-item="Holo Desk Mic ($119)" type="button">Add to Cart</button>
      </article>
    </section>

    <section id="cartPanel" class="card cart-summary" hidden>
      <h3>Your Cart</h3>
      <ul id="cartList"></ul>
      <button id="clearCartBtn" class="btn btn-outline" type="button">Clear Cart</button>
    </section>
  </main>

  <footer class="site-footer">Nova Tech Store · Website Studio Template · Created by Bibek Mahato</footer>
  <script src="script.js"></script>
</body>
</html>`,
          },
          {
            path: "style.css",
            language: "css",
            content: `${BASE_RESET_CSS}
.filters { display: flex; justify-content: center; gap: 10px; flex-wrap: wrap; }
.price { font-size: 20px; font-weight: 700; color: var(--accent); margin: 12px 0; }
.cart-summary { margin-top: 28px; }
#cartList { list-style: none; margin: 12px 0 16px; display: grid; gap: 6px; font-size: 14px; color: #cbd5e1; }`,
          },
          {
            path: "script.js",
            language: "javascript",
            content: `const cart = [];
const cartCountEl = document.getElementById("cartCount");
const cartPanel = document.getElementById("cartPanel");
const cartList = document.getElementById("cartList");

function renderCart() {
  if (!cartCountEl || !cartList || !cartPanel) return;
  cartCountEl.textContent = String(cart.length);
  cartList.innerHTML = cart.map((item) => "<li>• " + item + "</li>").join("");
  cartPanel.hidden = cart.length === 0;
}

document.querySelectorAll(".add-cart").forEach((btn) => {
  btn.addEventListener("click", () => {
    const item = btn.getAttribute("data-item") || "Item";
    cart.push(item);
    renderCart();
    console.log("Added to cart:", item);
  });
});

document.querySelectorAll(".filter-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const cat = btn.getAttribute("data-cat");
    document.querySelectorAll(".filter-btn").forEach((b) => b.classList.add("btn-outline"));
    btn.classList.remove("btn-outline");
    document.querySelectorAll(".product").forEach((card) => {
      const match = cat === "all" || card.getAttribute("data-cat") === cat;
      card.style.display = match ? "block" : "none";
    });
  });
});

document.getElementById("cartBtn")?.addEventListener("click", () => {
  if (cartPanel) {
    cartPanel.hidden = false;
    cartPanel.scrollIntoView({ behavior: "smooth" });
  }
});

document.getElementById("clearCartBtn")?.addEventListener("click", () => {
  cart.length = 0;
  renderCart();
});`,
          },
          { path: "assets/logo.svg", language: "html", content: SHARED_SVG_LOGO },
        ],
      };

    case "portfolio":
      return {
        projectName: "bibek-creative-portfolio",
        files: [
          {
            path: "index.html",
            language: "html",
            content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Developer Portfolio</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <header class="site-nav">
    <div class="container nav-inner">
      <a href="#top" class="brand">
        <img src="assets/logo.svg" alt="Portfolio Mark" />
        <span>Bibek Studio</span>
      </a>
      <nav class="nav-links">
        <a href="#projects">Projects</a>
        <a href="#contact">Contact</a>
      </nav>
    </div>
  </header>
  <main id="top" class="container">
    <section class="hero">
      <h1>Designing Intelligent Web &amp; AI Experiences</h1>
      <p>Full-stack developer, voice AI builder, and interactive UI engineer.</p>
      <a href="#projects" class="btn">Explore Work</a>
    </section>
    <section id="projects" class="grid-3">
      <article class="card">
        <h3>JASSI Voice Assistant</h3>
        <p>Multilingual Hindi, Nepali, and English continuous voice assistant.</p>
      </article>
      <article class="card">
        <h3>Autonomous Sensor Dashboard</h3>
        <p>Real-time telemetry interface built with responsive CSS grid.</p>
      </article>
      <article class="card">
        <h3>Open Learning Portal</h3>
        <p>Interactive math and STEM practice platform for students.</p>
      </article>
    </section>
    <section id="contact" class="card contact-box">
      <h3>Send a Message</h3>
      <form id="contactForm">
        <input id="senderName" type="text" placeholder="Your Name" required />
        <input id="senderEmail" type="email" placeholder="Email Address" required />
        <button class="btn" type="submit">Send Inquiry</button>
      </form>
      <p id="formFeedback" class="feedback"></p>
    </section>
  </main>
  <footer class="site-footer">Portfolio Website · Created by Bibek Mahato</footer>
  <script src="script.js"></script>
</body>
</html>`,
          },
          {
            path: "style.css",
            language: "css",
            content: `${BASE_RESET_CSS}
.contact-box { margin-top: 32px; max-width: 520px; margin-inline: auto; }
#contactForm { display: grid; gap: 10px; margin-top: 12px; }
#contactForm input { padding: 10px 12px; border-radius: 8px; border: 1px solid var(--border); background: #020617; color: #fff; }
.feedback { margin-top: 10px; font-size: 13px; color: var(--accent); }`,
          },
          {
            path: "script.js",
            language: "javascript",
            content: `const form = document.getElementById("contactForm");
const feedback = document.getElementById("formFeedback");
if (form && feedback) {
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = document.getElementById("senderName")?.value || "Friend";
    feedback.textContent = "Thank you, " + name + "! Your message was prepared.";
    form.reset();
    console.log("Portfolio contact form submitted for:", name);
  });
}`,
          },
          { path: "assets/logo.svg", language: "html", content: SHARED_SVG_LOGO },
        ],
      };

    case "school":
      return {
        projectName: "everest-horizon-school",
        files: [
          {
            path: "index.html",
            language: "html",
            content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Everest Horizon Academy</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <header class="site-nav">
    <div class="container nav-inner">
      <a href="#top" class="brand">
        <img src="assets/logo.svg" alt="School Crest" />
        <span>Everest Academy</span>
      </a>
      <nav class="nav-links">
        <a href="#programs">Programs</a>
        <a href="#notices">Notices</a>
      </nav>
    </div>
  </header>
  <main id="top" class="container">
    <section class="hero">
      <h1>Inspiring Young Innovators &amp; Future Scientists</h1>
      <p>STEM labs, robotics clubs, and holistic academics from Grades 1 to 12.</p>
      <button id="toggleNoticeBtn" class="btn" type="button">View Admission Notice</button>
    </section>
    <section id="notices" class="card notice-banner" hidden>
      <h3>2027 Admissions Open</h3>
      <p>Science &amp; Computer Scholarship Entrance Examination starts next month.</p>
    </section>
    <section id="programs" class="grid-3">
      <article class="card"><h3>Computer &amp; AI Lab</h3><p>Hands-on Python, HTML/CSS, and robotics projects.</p></article>
      <article class="card"><h3>Science Discovery</h3><p>Physics, Chemistry, and Biology experimental workshops.</p></article>
      <article class="card"><h3>Sports &amp; Arts</h3><p>Athletics, debate, music, and cultural leadership.</p></article>
    </section>
  </main>
  <footer class="site-footer">Everest Horizon Academy · Created by Bibek Mahato</footer>
  <script src="script.js"></script>
</body>
</html>`,
          },
          {
            path: "style.css",
            language: "css",
            content: `${BASE_RESET_CSS}
.notice-banner { border-color: var(--accent); margin-bottom: 20px; text-align: center; }`,
          },
          {
            path: "script.js",
            language: "javascript",
            content: `const btn = document.getElementById("toggleNoticeBtn");
const banner = document.getElementById("notices");
if (btn && banner) {
  btn.addEventListener("click", () => {
    banner.hidden = !banner.hidden;
    btn.textContent = banner.hidden ? "View Admission Notice" : "Hide Admission Notice";
  });
}`,
          },
          { path: "assets/logo.svg", language: "html", content: SHARED_SVG_LOGO },
        ],
      };

    case "landing":
      return {
        projectName: "pulse-ai-landing-page",
        files: [
          {
            path: "index.html",
            language: "html",
            content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>PulseAI Launch</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <header class="site-nav">
    <div class="container nav-inner">
      <a href="#top" class="brand">
        <img src="assets/logo.svg" alt="PulseAI Logo" />
        <span>PulseAI</span>
      </a>
      <button id="billingToggle" class="btn btn-outline" type="button">Billing: Monthly</button>
    </div>
  </header>
  <main id="top" class="container">
    <section class="hero">
      <h1>Ship Ideas 10x Faster with Voice Workflows</h1>
      <p>Turn spoken product ideas into clean, responsive interfaces automatically.</p>
      <a href="#pricing" class="btn">Compare Plans</a>
    </section>
    <section id="pricing" class="grid-3">
      <article class="card"><h3>Starter</h3><p class="price" data-month="$9/mo" data-year="$7/mo">$9/mo</p><p>Core workspace &amp; live preview.</p></article>
      <article class="card"><h3>Pro Studio</h3><p class="price" data-month="$24/mo" data-year="$19/mo">$24/mo</p><p>Unlimited projects &amp; AI debugger.</p></article>
      <article class="card"><h3>Team</h3><p class="price" data-month="$59/mo" data-year="$49/mo">$59/mo</p><p>Shared libraries &amp; priority builds.</p></article>
    </section>
  </main>
  <footer class="site-footer">PulseAI Product Landing · Created by Bibek Mahato</footer>
  <script src="script.js"></script>
</body>
</html>`,
          },
          {
            path: "style.css",
            language: "css",
            content: `${BASE_RESET_CSS}
.price { font-size: 24px; font-weight: 700; color: var(--accent); margin: 10px 0; }`,
          },
          {
            path: "script.js",
            language: "javascript",
            content: `let yearly = false;
const toggle = document.getElementById("billingToggle");
if (toggle) {
  toggle.addEventListener("click", () => {
    yearly = !yearly;
    toggle.textContent = yearly ? "Billing: Yearly (Save 20%)" : "Billing: Monthly";
    document.querySelectorAll(".price").forEach((el) => {
      el.textContent = el.getAttribute(yearly ? "data-year" : "data-month") || "";
    });
  });
}`,
          },
          { path: "assets/logo.svg", language: "html", content: SHARED_SVG_LOGO },
        ],
      };

    case "blog":
      return {
        projectName: "future-signal-blog",
        files: [
          {
            path: "index.html",
            language: "html",
            content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Future Signal Blog</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <header class="site-nav">
    <div class="container nav-inner">
      <a href="#top" class="brand">
        <img src="assets/logo.svg" alt="Journal Emblem" />
        <span>Future Signal</span>
      </a>
      <input id="blogSearch" type="search" placeholder="Search articles..." aria-label="Search articles" />
    </div>
  </header>
  <main id="top" class="container">
    <section class="hero">
      <h1>Engineering Notes &amp; Web Craft</h1>
      <p>Clear guides on modern CSS, voice interfaces, and resilient web apps.</p>
    </section>
    <section class="grid-3">
      <article class="card post"><h3>Designing Responsive Grids</h3><p>Use CSS Grid auto-fit and fluid clamp typography for every screen.</p></article>
      <article class="card post"><h3>Voice UI Best Practices</h3><p>Give clear visual feedback while listening and speaking aloud.</p></article>
      <article class="card post"><h3>Safe Preview Sandboxing</h3><p>Isolate untrusted markup safely with iframe sandbox attributes.</p></article>
    </section>
  </main>
  <footer class="site-footer">Future Signal Blog · Created by Bibek Mahato</footer>
  <script src="script.js"></script>
</body>
</html>`,
          },
          {
            path: "style.css",
            language: "css",
            content: `${BASE_RESET_CSS}
#blogSearch { padding: 8px 12px; border-radius: 8px; border: 1px solid var(--border); background: #020617; color: #fff; font-size: 13px; }`,
          },
          {
            path: "script.js",
            language: "javascript",
            content: `const searchInput = document.getElementById("blogSearch");
if (searchInput) {
  searchInput.addEventListener("input", () => {
    const query = searchInput.value.toLowerCase().trim();
    document.querySelectorAll(".post").forEach((card) => {
      const match = card.textContent.toLowerCase().includes(query);
      card.style.display = match ? "block" : "none";
    });
  });
}`,
          },
          { path: "assets/logo.svg", language: "html", content: SHARED_SVG_LOGO },
        ],
      };

    case "business":
    default:
      return {
        projectName: "apex-digital-business",
        files: [
          {
            path: "index.html",
            language: "html",
            content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Apex Digital Solutions</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <header class="site-nav">
    <div class="container nav-inner">
      <a href="#top" class="brand">
        <img src="assets/logo.svg" alt="Apex Digital" />
        <span>Apex Digital</span>
      </a>
      <nav class="nav-links">
        <a href="#services">Services</a>
        <a href="#consult">Book Call</a>
      </nav>
    </div>
  </header>

  <main id="top" class="container">
    <section class="hero">
      <h1>Modern Software &amp; Growth Engineering</h1>
      <p>We partner with ambitious businesses to build fast websites, AI automation, and cloud systems.</p>
      <a href="#consult" class="btn">Schedule Strategy Call</a>
    </section>

    <section id="services" class="grid-3">
      <article class="card"><h3>Web Architecture</h3><p>Responsive web platforms engineered for speed and clarity.</p></article>
      <article class="card"><h3>AI Integration</h3><p>Practical voice and workflow automation tailored to your team.</p></article>
      <article class="card"><h3>UI Systems</h3><p>Accessible design systems that convert across desktop and mobile.</p></article>
    </section>

    <section id="consult" class="card consult-card">
      <h3>Request a Consultation</h3>
      <form id="consultForm">
        <input id="clientName" type="text" placeholder="Your Name" required />
        <input id="clientCompany" type="text" placeholder="Company Name" required />
        <button class="btn" type="submit">Request Callback</button>
      </form>
      <p id="consultStatus" class="status-msg"></p>
    </section>
  </main>

  <footer class="site-footer">Apex Digital Solutions · Created by Bibek Mahato</footer>
  <script src="script.js"></script>
</body>
</html>`,
          },
          {
            path: "style.css",
            language: "css",
            content: `${BASE_RESET_CSS}
.consult-card { margin-top: 32px; max-width: 520px; margin-inline: auto; }
#consultForm { display: grid; gap: 10px; margin-top: 12px; }
#consultForm input { padding: 10px 12px; border-radius: 8px; border: 1px solid var(--border); background: #020617; color: #fff; }
.status-msg { margin-top: 10px; font-size: 13px; color: var(--accent); }`,
          },
          {
            path: "script.js",
            language: "javascript",
            content: `const consultForm = document.getElementById("consultForm");
const consultStatus = document.getElementById("consultStatus");
if (consultForm && consultStatus) {
  consultForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = document.getElementById("clientName")?.value || "Client";
    consultStatus.textContent = "Request recorded for " + name + ". Thank you!";
    consultForm.reset();
    console.log("Consultation request received:", name);
  });
}`,
          },
          { path: "assets/logo.svg", language: "html", content: SHARED_SVG_LOGO },
        ],
      };
  }
}
