(() => {
  "use strict";

  const RULE_PROSE_TR = {
    "WFG-001": {
      title: "Sabitlenmemiş Harici Eylem Sürümü",
      shortDesc: "Değişken etiketler yerine sabit sürüm kimliği kullanılmaması",
      problem:
        "Dışarıdan kullanılan eklentiler sabit bir sürüm kimliğine bağlanmamış; kaynak güncellenirse istenmeyen kod çalışabilir.",
      promptTask:
        "Belirtilen dosyalardaki harici eylem (uses) referanslarını güncel 40 karakterli commit SHA kimliğine sabitle, okunabilirlik için satır sonuna yorum olarak eski sürüm etiketini ekle ve mevcut iş akışı davranışını bozma.",
    },
    "WFG-002": {
      title: "Yetkili Bağlamda Güvensiz Kod İndirme",
      shortDesc: "Dışarıdan gelen değişiklik isteği kodunun yüksek yetkiyle çalıştırılması",
      problem:
        "Yüksek yetkili tetikleyici altında dışarıdan gelen kod indiriliyor; bu durum gizli anahtarların sızmasına yol açabilir.",
      promptTask:
        "pull_request_target tetikleyicisi altında dışarıdan gelen değişiklik isteği kodunu indiren adımları güvenli hale getir; güvenilmeyen kod çalıştırılıyorsa tetikleyiciyi standart pull_request yap veya yetkili adımları güvenli şekilde ayır.",
    },
    "WFG-003": {
      title: "Doğrudan Komut Enjeksiyonu Riski",
      shortDesc: "Kullanıcı kaynaklı başlık veya yorum metinlerinin doğrudan komuta yazılması",
      problem:
        "Dışarıdan değiştirilebilen başlık veya yorum metinleri doğrudan komut içine yerleştirilmiş.",
      promptTask:
        "Çalıştırma komutları içinde doğrudan kullanılan harici bağlam ifadelerini adımın ortam değişkenine (env) taşı ve kabuk komutu içinde çift tırnakla güvenli şekilde kullan.",
    },
    "WFG-004": {
      title: "Aşırı Geniş veya Tanımsız Erişim Yetkisi",
      shortDesc: "Otomasyon belirtecine gereğinden fazla yazma yetkisi verilmesi",
      problem:
        "İş akışının erişim izinleri kısıtlanmamış; bir adım ele geçirilirse depoda yetkisiz değişiklik yapılabilir.",
      promptTask:
        "İş akışı için en az yetki ilkesini uygula; en üst seviyede yalnızca okuma yetkisi tanımla ve yalnızca gerçekten yazma gerektiren görevlere kısıtlı yazma izni ver.",
    },
    "WFG-005": {
      title: "Özel Sunucu Üzerinde Çalıştırma Riski",
      shortDesc: "Paylaşılan veya şirket içi özel sunucuların dış tetikleyicilere açılması",
      problem:
        "Görev paylaşılan özel bir sunucuda çalışıyor; önceki çalıştırmalardan kalan veriler risk oluşturabilir.",
      promptTask:
        "Özel sunucu (self-hosted) kullanımını gözden geçir; dışarıdan tetiklenen akışları standart geçici bulut ortamına taşı veya özel sunucuya erişimi yalnızca onaylı dahili dallarla sınırla.",
    },
    "WFG-006": {
      title: "Doğrulanmamış Çıktı Dosyası Kullanımı",
      shortDesc: "Önceki çalışmadan gelen dosyaların yetkili akışta doğrudan işlenmesi",
      problem:
        "Yüksek yetkili iş akışı, daha düşük yetkili bir çalışmadan gelen dosyaları doğrulamadan indiriyor.",
      promptTask:
        "workflow_run içinde indirilen dosyaların kaynağını doğrula; yalnızca beklenen güvenli iş akışından geldiğini kontrol et ve indirilen içerikten doğrudan betik çalıştırılmasını engelle.",
    },
    "WFG-007": {
      title: "İnternetten İndirilen Betiğin Doğrudan Çalıştırılması",
      shortDesc: "Bütünlük doğrulaması yapılmadan uzak betik çalıştırılması",
      problem:
        "Uzak adresten indirilen dosya doğrulanmadan doğrudan çalıştırılıyor.",
      promptTask:
        "Uzak adresten indirilen betiği doğrudan kabuğa yönlendirmek yerine önce dosyaya indir, bütünlük veya özet doğrulaması ekle ve yalnızca doğrulandıktan sonra çalıştır.",
    },
    "WFG-008": {
      title: "Yüksek Yetkili Konteyner Kullanımı",
      shortDesc: "Konteyner izolasyonunu kaldıran ayar veya soket paylaşımı",
      problem:
        "Konteyner tam yetkili modda başlatılmış veya ana makine soketine bağlanmış.",
      promptTask:
        "Konteyner ayarlarındaki tam yetkili (privileged) modu ve ana makine soket paylaşımını kaldır; görevin ek ayrıcalık olmadan çalışmasını sağla.",
    },
    "WFG-009": {
      title: "Gizli Anahtar Sızıntısı Riski",
      shortDesc: "Gizli anahtarların çıktıya yazdırılması veya adres içinde kullanılması",
      problem:
        "Gizli bir anahtarın kayıt çıktısına yansımasına veya web adresi içinde görünmesine yol açabilecek bir kullanım tespit edildi.",
      promptTask:
        "Gizli anahtarların kayıt çıktısına yazılmasını, hata izleme modunun açık kalmasını veya web adresi içinde açıkça taşınmasını engelleyerek bunları güvenli ortam değişkeni ya da yetkilendirme başlığına taşı.",
    },
    "WFG-010": {
      title: "Zaman Aşımı Sınırının Eksik Olması",
      shortDesc: "Görevin takılı kalmasına karşı süre sınırı konulmaması",
      problem:
        "Görev için süre sınırı belirlenmemiş; işlem takılı kalırsa saatlerce kaynak tüketebilir.",
      promptTask:
        "Belirtilen iş akışı görevlerine işlem süresine uygun makul bir zaman aşımı (timeout-minutes) değeri ekle.",
    },
  };

  const SEVERITY_LABELS_TR = {
    critical: "Kritik",
    high: "Yüksek",
    medium: "Orta",
    low: "Düşük",
    info: "Bilgi",
  };

  const SEVERITY_ORDER = {
    critical: 4,
    high: 3,
    medium: 2,
    low: 1,
    info: 0,
  };

  const FILTER_BASE_LABELS = {
    all: "Tümü",
    critical: "Kritik",
    high: "Yüksek",
    medium: "Orta",
    low: "Düşük",
  };

  const state = {
    currentStep: 1,
    maxReachedStep: 1,
    targetLabel: "",
    failOn: "high",
    ignoredRules: new Set(),
    severityFilter: "all",
    lastScan: null,
    repos: [],
    loadingRepos: false,
  };

  const els = {
    brandLogo: document.getElementById("brand-logo"),
    githubBadge: document.getElementById("github-badge"),
    noticeBanner: document.getElementById("notice-banner"),
    errorBanner: document.getElementById("error-banner"),
    step1Title: document.getElementById("step1-title"),
    step1Desc: document.getElementById("step1-desc"),
    btnStep1Back: document.getElementById("btn-step1-back"),
    repoModeGrid: document.getElementById("repo-mode-grid"),
    tabMyRepos: document.getElementById("tab-my-repos"),
    tabPublicRepo: document.getElementById("tab-public-repo"),
    panelMyRepos: document.getElementById("panel-my-repos"),
    panelPublicRepo: document.getElementById("panel-public-repo"),
    inputRepoSearch: document.getElementById("input-repo-search"),
    btnToggleToken: document.getElementById("btn-toggle-token"),
    tokenBox: document.getElementById("token-box"),
    inputGithubToken: document.getElementById("input-github-token"),
    btnApplyToken: document.getElementById("btn-apply-token"),
    btnFetchRepos: document.getElementById("btn-fetch-repos"),
    repoCount: document.getElementById("repo-count"),
    repoCards: document.getElementById("repo-cards"),
    inputGithubRepo: document.getElementById("input-github-repo"),
    inputGithubRef: document.getElementById("input-github-ref"),
    btnConfirmGithub: document.getElementById("btn-confirm-github"),
    step2TargetSubtitle: document.getElementById("step2-target-subtitle"),
    step3TargetSubtitle: document.getElementById("step3-target-subtitle"),
    ignoreOptions: document.getElementById("ignore-options"),
    btnIgnoreClear: document.getElementById("btn-ignore-clear"),
    btnRunScan: document.getElementById("btn-run-scan"),
    btnNewScan: document.getElementById("btn-new-scan"),
    btnCopyAllPrompts: document.getElementById("btn-copy-all-prompts"),
    reportTitle: document.getElementById("report-title"),
    reportSubtitle: document.getElementById("report-subtitle"),
    statusBadge: document.getElementById("status-badge"),
    kpiFiles: document.getElementById("kpi-files"),
    kpiTotal: document.getElementById("kpi-total"),
    kpiCritHigh: document.getElementById("kpi-crit-high"),
    findingsEmpty: document.getElementById("findings-empty"),
    findingsList: document.getElementById("findings-list"),
  };

  function authHeaders() {
    const token = els.inputGithubToken.value.trim();
    return token ? { "X-GitHub-Token": token } : {};
  }

  function createTextEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    el.textContent = text;
    return el;
  }

  function createLogoSpinner(size) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("aria-label", "Yükleniyor");
    svg.setAttribute("class", "is-spinning");

    const outer = document.createElementNS(ns, "circle");
    outer.setAttribute("cx", "12");
    outer.setAttribute("cy", "12");
    outer.setAttribute("r", "9");
    outer.setAttribute("stroke", "currentColor");
    outer.setAttribute("stroke-width", "1.8");
    outer.setAttribute("stroke-dasharray", "18 8");

    const inner = document.createElementNS(ns, "circle");
    inner.setAttribute("cx", "12");
    inner.setAttribute("cy", "12");
    inner.setAttribute("r", "4");
    inner.setAttribute("stroke", "currentColor");
    inner.setAttribute("stroke-width", "1.8");

    svg.append(outer, inner);
    return svg;
  }

  function shortFileName(filePath) {
    const parts = String(filePath).split("/");
    return parts[parts.length - 1] || filePath;
  }

  function relativeRepoFile(filePath) {
    const str = String(filePath);
    const idx = str.indexOf("/.github/");
    if (idx !== -1) {
      return str.slice(idx + 1);
    }
    return shortFileName(str);
  }

  function formatLocationsForPrompt(locations) {
    const byFile = new Map();
    for (const loc of locations) {
      const rel = relativeRepoFile(loc.file_path);
      if (!byFile.has(rel)) {
        byFile.set(rel, []);
      }
      byFile.get(rel).push(loc.line);
    }
    const parts = [];
    for (const [file, lines] of byFile.entries()) {
      const uniqueLines = Array.from(new Set(lines)).sort((a, b) => a - b);
      parts.push(file + " (Satır " + uniqueLines.join(", ") + ")");
    }
    return parts.join(", ");
  }

  function buildSingleFixPrompt(group, repoTarget) {
    const prose = RULE_PROSE_TR[group.rule_id] || {
      title: group.title,
      promptTask: group.remediation,
    };
    const sevLabel = SEVERITY_LABELS_TR[group.severity] || group.severity;
    const locationsText = formatLocationsForPrompt(group.locations);
    const targetName = repoTarget || "Bu depo";

    return (
      targetName +
      " deposundaki aşağıdaki güvenlik sorununu düzelt:\n" +
      "- Sorun: " +
      prose.title +
      " (" +
      sevLabel +
      ")\n" +
      "- Konumlar: " +
      locationsText +
      "\n" +
      "- Yapılacak işlem: " +
      prose.promptTask
    );
  }

  function buildAllFixesPrompt(groups, repoTarget) {
    const targetName = repoTarget || "Bu depo";
    const lines = [
      targetName +
        " deposundaki iş akışı dosyalarında tespit edilen aşağıdaki güvenlik sorunlarını mevcut davranışı bozmadan sırayla düzelt:",
      "",
    ];
    groups.forEach((group, idx) => {
      const prose = RULE_PROSE_TR[group.rule_id] || {
        title: group.title,
        promptTask: group.remediation,
      };
      const sevLabel = SEVERITY_LABELS_TR[group.severity] || group.severity;
      const locationsText = formatLocationsForPrompt(group.locations);
      lines.push(
        idx +
          1 +
          ". " +
          prose.title +
          " (" +
          sevLabel +
          ") - Konumlar: " +
          locationsText,
      );
      lines.push("   Yapılacak: " + prose.promptTask);
    });
    return lines.join("\n");
  }

  async function copyText(text, buttonEl, defaultLabel) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const temp = document.createElement("textarea");
        temp.value = text;
        document.body.appendChild(temp);
        temp.select();
        document.execCommand("copy");
        temp.remove();
      }
      buttonEl.textContent = "Kopyalandı";
      setTimeout(() => {
        buttonEl.textContent = defaultLabel;
      }, 1500);
    } catch {
      showError("Pano erişimi tarayıcı tarafından engellendi.");
    }
  }

  function showNotice(message) {
    if (!message) {
      els.noticeBanner.classList.add("hidden");
      els.noticeBanner.textContent = "";
      return;
    }
    els.noticeBanner.textContent = message;
    els.noticeBanner.classList.remove("hidden");
  }

  function showError(message) {
    if (!message) {
      els.errorBanner.classList.add("hidden");
      els.errorBanner.textContent = "";
      return;
    }
    els.errorBanner.textContent = message;
    els.errorBanner.classList.remove("hidden");
  }

  function setStatus(label, kind) {
    els.statusBadge.textContent = label;
    els.statusBadge.className = "status-badge status-" + kind;
  }

  function setRepoMode(mode) {
    showError("");
    if (!mode) {
      els.repoModeGrid.classList.remove("hidden");
      els.panelMyRepos.classList.add("hidden");
      els.panelPublicRepo.classList.add("hidden");
      els.btnStep1Back.classList.add("hidden");
      els.step1Title.textContent = "Denetlenecek GitHub deposunu seçin";
      els.step1Desc.textContent = "Başlamak için aşağıdaki iki yöntemden birini seçin.";
      return;
    }

    const isMine = mode === "mine";
    els.repoModeGrid.classList.add("hidden");
    els.panelMyRepos.classList.toggle("hidden", !isMine);
    els.panelPublicRepo.classList.toggle("hidden", isMine);
    els.btnStep1Back.classList.remove("hidden");
    els.step1Title.textContent = isMine
      ? "Hesabınızdaki depolardan seçin"
      : "Herkese açık bir depo adı girin";
    els.step1Desc.textContent = isMine
      ? "Listeden bir depoya tıkladığınızda otomatik olarak ayarlara geçilir."
      : "Depo adını yazıp aşağıdaki butonla devam edin.";
  }

  function goToStep(stepNum) {
    state.currentStep = stepNum;
    if (stepNum > state.maxReachedStep) {
      state.maxReachedStep = stepNum;
    }

    [1, 2, 3, 4].forEach((n) => {
      const stage = document.getElementById("step-" + n);
      if (stage) {
        stage.classList.toggle("hidden", n !== stepNum);
      }
      const navBtn = document.querySelector("[data-step-nav='" + n + "']");
      if (navBtn) {
        navBtn.classList.toggle("active", n === stepNum);
        navBtn.classList.toggle(
          "completed",
          n < stepNum || (n < state.maxReachedStep && n !== stepNum),
        );
        navBtn.disabled = n > state.maxReachedStep;
      }
    });

    if (stepNum === 2 && state.targetLabel) {
      els.step2TargetSubtitle.textContent =
        "Seçilen depo (" + state.targetLabel + ") için uyarı seviyesini seçin; seçim yaptığınızda sonraki adıma geçilir.";
    }
    if (stepNum === 3 && state.targetLabel) {
      els.step3TargetSubtitle.textContent =
        "Seçilen depo (" + state.targetLabel + ") için atlanmasını istediğiniz kontrolleri işaretleyip denetimi başlatabilirsiniz.";
    }
  }

  function renderRepoCards() {
    const query = els.inputRepoSearch.value.trim().toLowerCase();
    const filtered = query
      ? state.repos.filter(
          (r) =>
            r.full_name.toLowerCase().includes(query) ||
            (r.description && r.description.toLowerCase().includes(query)),
        )
      : state.repos;

    els.repoCards.textContent = "";
    els.repoCount.textContent = String(filtered.length);

    if (state.loadingRepos && state.repos.length === 0) {
      const wrap = document.createElement("div");
      wrap.className = "repo-spinner-wrap";
      wrap.appendChild(createLogoSpinner(34));
      els.repoCards.appendChild(wrap);
      return;
    }

    if (filtered.length === 0) {
      els.repoCards.appendChild(
        createTextEl(
          "div",
          "empty-state",
          state.repos.length === 0
            ? "Taranabilir depo bulunamadı veya GitHub bağlantısı kurulamadı."
            : "Aramanıza uygun depo bulunamadı.",
        ),
      );
      return;
    }

    const selectedName = els.inputGithubRepo.value.trim();
    for (const repo of filtered) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "repo-item" + (repo.full_name === selectedName ? " selected" : "");
      btn.appendChild(createTextEl("span", "repo-item-name", repo.full_name));

      const visibilityText = repo.private ? "Özel depo" : "Herkese açık depo";
      const wfText = repo.workflow_count
        ? visibilityText + " · " + repo.workflow_count + " dosya"
        : visibilityText;
      btn.appendChild(createTextEl("span", "repo-item-meta", wfText));

      btn.addEventListener("click", () => {
        els.inputGithubRepo.value = repo.full_name;
        const refVal = els.inputGithubRef.value.trim();
        state.targetLabel = refVal ? repo.full_name + " (" + refVal + ")" : repo.full_name;
        renderRepoCards();
        showError("");
        goToStep(2);
      });
      els.repoCards.appendChild(btn);
    }
  }

  async function refreshGithubStatusAndRepos(forceRefresh = false) {
    els.githubBadge.textContent = "Bağlanıyor...";
    state.loadingRepos = true;
    els.brandLogo.classList.add("is-spinning");
    els.btnFetchRepos.disabled = true;
    renderRepoCards();
    try {
      const statusResp = await fetch("/api/github/status", { headers: authHeaders() });
      const statusData = await statusResp.json();
      if (!statusResp.ok || !statusData.connected) {
        els.githubBadge.textContent = "GitHub bağlı değil";
        if (statusData.error) {
          showError(statusData.error);
        }
        return;
      }

      els.githubBadge.textContent = "Bağlı hesap: " + statusData.user;

      const endpoint = forceRefresh ? "/api/github/repos?refresh=1" : "/api/github/repos";
      const reposResp = await fetch(endpoint, { headers: authHeaders() });
      const reposData = await reposResp.json();
      if (!reposResp.ok) {
        showError(reposData.error || "Depo listesi alınamadı.");
        return;
      }

      state.repos = reposData.repos || [];
    } catch {
      els.githubBadge.textContent = "Bağlantı hatası";
      showError("GitHub durumu alınamadı.");
    } finally {
      state.loadingRepos = false;
      els.brandLogo.classList.remove("is-spinning");
      els.btnFetchRepos.disabled = false;
      renderRepoCards();
    }
  }

  function renderIgnoreChecklist(rules) {
    els.ignoreOptions.textContent = "";
    for (const r of rules) {
      const prose = RULE_PROSE_TR[r.rule_id] || {
        title: r.title,
        shortDesc: r.description,
      };
      const sevLabel = SEVERITY_LABELS_TR[r.severity] || r.severity;

      const label = document.createElement("label");
      label.className = "ignore-option";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.value = r.rule_id;
      checkbox.checked = state.ignoredRules.has(r.rule_id);
      checkbox.addEventListener("change", () => {
        if (checkbox.checked) {
          state.ignoredRules.add(r.rule_id);
        } else {
          state.ignoredRules.delete(r.rule_id);
        }
      });

      const body = document.createElement("div");
      body.className = "ignore-option-body";

      const top = document.createElement("div");
      top.className = "ignore-option-top";
      top.appendChild(createTextEl("span", "ignore-option-title", prose.title));
      top.appendChild(createTextEl("span", "sev-pill sev-" + r.severity, sevLabel));

      const desc = createTextEl("span", "ignore-option-desc", prose.shortDesc);

      body.append(top, desc);
      label.append(checkbox, body);
      els.ignoreOptions.appendChild(label);
    }
  }

  async function loadRules() {
    try {
      const resp = await fetch("/api/rules");
      const data = await resp.json();
      renderIgnoreChecklist(data.rules || []);
    } catch {
      showError("Denetim kuralları yüklenemedi.");
    }
  }

  function updateFilterPillCounts(allFindings) {
    const counts = { all: allFindings.length, critical: 0, high: 0, medium: 0, low: 0 };
    for (const f of allFindings) {
      if (Object.hasOwn(counts, f.severity)) {
        counts[f.severity] += 1;
      }
    }
    document.querySelectorAll(".filter-pill").forEach((pill) => {
      const sev = pill.dataset.severity;
      const base = FILTER_BASE_LABELS[sev] || sev;
      const cnt = counts[sev] ?? 0;
      pill.textContent = base + " (" + cnt + ")";
      pill.classList.toggle("filter-pill-muted", sev !== "all" && cnt === 0);
    });
  }

  function groupFindings(findings) {
    const map = new Map();
    for (const f of findings) {
      const key = f.rule_id + "::" + f.severity;
      let group = map.get(key);
      if (!group) {
        group = {
          rule_id: f.rule_id,
          severity: f.severity,
          title: f.title,
          message: f.message,
          remediation: f.remediation,
          locations: [],
        };
        map.set(key, group);
      }
      group.locations.push({ file_path: f.file_path, line: f.line });
    }
    return Array.from(map.values()).sort((a, b) => {
      const diff = (SEVERITY_ORDER[b.severity] || 0) - (SEVERITY_ORDER[a.severity] || 0);
      if (diff !== 0) return diff;
      return b.locations.length - a.locations.length;
    });
  }

  function renderFindings() {
    const report = state.lastScan ? state.lastScan.report : null;
    const allFindings = report && Array.isArray(report.findings) ? report.findings : [];
    updateFilterPillCounts(allFindings);

    const filtered = state.severityFilter === "all"
      ? allFindings
      : allFindings.filter((f) => f.severity === state.severityFilter);

    els.findingsList.textContent = "";
    els.btnCopyAllPrompts.classList.toggle("hidden", filtered.length === 0);

    if (!state.lastScan) {
      els.findingsEmpty.textContent = "Denetim sonuçları burada listelenecek.";
      els.findingsEmpty.classList.remove("hidden");
      els.findingsList.classList.add("hidden");
      return;
    }

    if (filtered.length === 0) {
      const filesCount = report && report.summary ? report.summary.files_scanned : 0;
      if (filesCount === 0) {
        els.findingsEmpty.textContent =
          "Bu depoda incelenecek bir iş akışı dosyası bulunamadı.";
      } else if (allFindings.length === 0) {
        els.findingsEmpty.textContent =
          "Harika haber: İncelenen dosyalarda hiçbir güvenlik sorunu tespit edilmedi.";
      } else {
        els.findingsEmpty.textContent = "Seçilen önem derecesine uygun bir bulgu bulunmuyor.";
      }
      els.findingsEmpty.classList.remove("hidden");
      els.findingsList.classList.add("hidden");
      return;
    }

    els.findingsEmpty.classList.add("hidden");
    els.findingsList.classList.remove("hidden");

    const groups = groupFindings(filtered);
    const repoTarget = els.inputGithubRepo.value.trim() || state.targetLabel;

    for (const group of groups) {
      const prose = RULE_PROSE_TR[group.rule_id] || {
        title: group.title,
        problem: group.message,
        promptTask: group.remediation,
      };
      const sevLabel = SEVERITY_LABELS_TR[group.severity] || group.severity;

      const card = document.createElement("article");
      card.className = "finding-card finding-card-" + group.severity;

      const head = document.createElement("div");
      head.className = "finding-card-head";

      const titleGroup = document.createElement("div");
      titleGroup.className = "finding-card-title-group";
      titleGroup.appendChild(createTextEl("span", "sev-pill sev-" + group.severity, sevLabel));
      titleGroup.appendChild(createTextEl("span", "finding-card-title", prose.title));

      const countBadge = createTextEl(
        "span",
        "finding-count-badge",
        group.locations.length + " yerde tespit edildi",
      );

      head.append(titleGroup, countBadge);

      const problemEl = createTextEl("div", "finding-problem", prose.problem);

      const chips = document.createElement("div");
      chips.className = "location-chips";
      for (const loc of group.locations) {
        const chip = createTextEl(
          "span",
          "location-chip",
          shortFileName(loc.file_path) + " · Satır " + loc.line,
        );
        chip.title = loc.file_path + " (Satır " + loc.line + ")";
        chips.appendChild(chip);
      }

      const details = document.createElement("details");
      details.className = "finding-fix-toggle";
      const summary = document.createElement("summary");
      summary.textContent = "Düzeltme Yönergesi";

      const promptBox = document.createElement("div");
      promptBox.className = "finding-prompt-box";
      const promptText = buildSingleFixPrompt(group, repoTarget);
      const promptPara = createTextEl("p", "finding-prompt-text", promptText);

      const actionsRow = document.createElement("div");
      actionsRow.className = "finding-prompt-actions";
      const copyBtn = createTextEl("button", "btn btn-primary btn-copy-prompt", "Metni Kopyala");
      copyBtn.type = "button";
      copyBtn.addEventListener("click", () => copyText(promptText, copyBtn, "Metni Kopyala"));
      actionsRow.appendChild(copyBtn);

      promptBox.append(promptPara, actionsRow);
      details.append(summary, promptBox);

      card.append(head, problemEl, chips, details);
      els.findingsList.appendChild(card);
    }
  }

  function renderScanResult(data) {
    state.lastScan = data;
    const summary = data.report.summary;
    const bySev = summary.by_severity || {};
    const critHigh = (bySev.critical || 0) + (bySev.high || 0);

    els.kpiFiles.textContent = String(summary.files_scanned);
    els.kpiTotal.textContent = String(summary.total_findings);
    els.kpiCritHigh.textContent = String(critHigh);

    els.reportTitle.textContent = (state.targetLabel || "Seçilen Depo") + " Denetim Özeti";

    if (summary.files_scanned === 0) {
      setStatus("Dosya Bulunamadı", "idle");
      els.reportSubtitle.textContent = "Seçilen depoda taranacak bir iş akışı dosyası yer almıyor.";
      showNotice(
        "Seçilen depoda taranacak iş akışı dosyası bulunamadı. Başka bir depo seçerek yeni bir denetim başlatabilirsiniz.",
      );
    } else if (data.exit_code === 0) {
      setStatus("Sorun Tespit Edilmedi", "ok");
      els.reportSubtitle.textContent =
        summary.files_scanned + " dosya incelendi, belirlediğiniz eşik üzerinde risk bulunmadı.";
    } else if (data.exit_code === 1) {
      setStatus("Dikkat Gereken Bulgular Var", "warn");
      els.reportSubtitle.textContent =
        summary.files_scanned + " dosya incelendi ve " + summary.total_findings + " iyileştirme noktası bulundu.";
    } else {
      setStatus("Denetim Hatası", "err");
      els.reportSubtitle.textContent = "İnceleme sırasında beklenmeyen bir sorun oluştu.";
    }

    const errors = data.report.errors || [];
    if (errors.length > 0) {
      showError("Bazı dosyalar okunamadı. Lütfen dosya biçiminin geçerli olduğundan emin olun.");
    } else {
      showError("");
    }

    renderFindings();
  }

  async function runScan() {
    const repoName = els.inputGithubRepo.value.trim();
    if (!repoName) {
      showError("Lütfen listeden bir depo seçin veya depo adını yazın.");
      goToStep(1);
      return;
    }

    const payload = {
      github_repo: repoName,
      fail_on: state.failOn,
      ignore: Array.from(state.ignoredRules).sort().join(","),
    };
    const refVal = els.inputGithubRef.value.trim();
    if (refVal) {
      payload.ref = refVal;
    }

    showNotice("");
    showError("");
    els.btnRunScan.disabled = true;
    els.btnRunScan.textContent = "Denetleniyor...";
    els.brandLogo.classList.add("is-spinning");
    goToStep(4);
    els.reportTitle.textContent = (state.targetLabel || repoName) + " Denetleniyor";
    els.reportSubtitle.textContent = "Güvenlik kontrolleri uygulanıyor, lütfen bekleyin...";
    setStatus("İnceleniyor...", "running");

    try {
      const resp = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify(payload),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setStatus("Başarısız", "err");
        els.reportSubtitle.textContent = "Denetim tamamlanamadı.";
        showError(data.error || "Denetim sırasında bir hata oluştu.");
        return;
      }
      renderScanResult(data);
    } catch {
      setStatus("Bağlantı Hatası", "err");
      els.reportSubtitle.textContent = "Sunucuya ulaşılamadı.";
      showError("Yerel denetim sunucusuyla bağlantı kurulamadı.");
    } finally {
      els.brandLogo.classList.remove("is-spinning");
      els.btnRunScan.disabled = false;
      els.btnRunScan.textContent = "Denetimi Başlat";
    }
  }

  function resetWizard() {
    state.targetLabel = "";
    state.maxReachedStep = 1;
    state.severityFilter = "all";
    document.querySelectorAll(".filter-pill").forEach((p) => {
      p.classList.toggle("active", p.dataset.severity === "all");
    });
    showNotice("");
    showError("");
    setRepoMode(null);
    goToStep(1);
  }

  document.querySelectorAll("[data-step-nav]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = Number(btn.dataset.stepNav);
      if (target <= state.maxReachedStep) {
        goToStep(target);
      }
    });
  });

  document.querySelectorAll("[data-go-step]").forEach((btn) => {
    btn.addEventListener("click", () => {
      goToStep(Number(btn.dataset.goStep));
    });
  });

  els.tabMyRepos.addEventListener("click", () => setRepoMode("mine"));
  els.tabPublicRepo.addEventListener("click", () => setRepoMode("public"));
  els.btnStep1Back.addEventListener("click", () => setRepoMode(null));

  els.inputRepoSearch.addEventListener("input", renderRepoCards);
  els.btnFetchRepos.addEventListener("click", () => refreshGithubStatusAndRepos(true));
  els.btnApplyToken.addEventListener("click", () => refreshGithubStatusAndRepos(true));

  els.btnToggleToken.addEventListener("click", () => {
    els.tokenBox.classList.toggle("hidden");
  });

  els.btnConfirmGithub.addEventListener("click", () => {
    const repo = els.inputGithubRepo.value.trim();
    if (!repo) {
      showError("Lütfen listeden bir depo seçin veya depo adını yazın.");
      return;
    }
    showError("");
    const refVal = els.inputGithubRef.value.trim();
    state.targetLabel = refVal ? repo + " (" + refVal + ")" : repo;
    goToStep(2);
  });

  document.querySelectorAll("[data-fail-on]").forEach((card) => {
    card.addEventListener("click", () => {
      state.failOn = card.dataset.failOn;
      document.querySelectorAll("[data-fail-on]").forEach((c) => {
        c.classList.toggle("active", c === card);
      });
      goToStep(3);
    });
  });

  els.btnIgnoreClear.addEventListener("click", () => {
    state.ignoredRules.clear();
    els.ignoreOptions.querySelectorAll("input[type='checkbox']").forEach((cb) => {
      cb.checked = false;
    });
  });

  els.btnRunScan.addEventListener("click", runScan);
  els.btnNewScan.addEventListener("click", resetWizard);

  els.btnCopyAllPrompts.addEventListener("click", () => {
    const report = state.lastScan ? state.lastScan.report : null;
    const allFindings = report && Array.isArray(report.findings) ? report.findings : [];
    const filtered = state.severityFilter === "all"
      ? allFindings
      : allFindings.filter((f) => f.severity === state.severityFilter);
    if (filtered.length === 0) return;

    const groups = groupFindings(filtered);
    const repoTarget = els.inputGithubRepo.value.trim() || state.targetLabel;
    const combinedPrompt = buildAllFixesPrompt(groups, repoTarget);
    copyText(combinedPrompt, els.btnCopyAllPrompts, "Tüm Sorunlar İçin Metni Kopyala");
  });

  document.querySelectorAll(".filter-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      state.severityFilter = pill.dataset.severity;
      document.querySelectorAll(".filter-pill").forEach((p) => {
        p.classList.toggle("active", p === pill);
      });
      renderFindings();
    });
  });

  loadRules();
  refreshGithubStatusAndRepos();
  setRepoMode(null);
  goToStep(1);
})();
