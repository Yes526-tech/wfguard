(() => {
  "use strict";

  const RULE_PROSE_TR = {
    "WFG-001": {
      title: "Sabitlenmemiş Harici Eylem Sürümü",
      shortDesc: "Değişken etiketler yerine sabit sürüm kimliği kullanılmaması",
      problem:
        "Dışarıdan kullanılan eklentiler sabit bir sürüm kimliğine bağlanmamış; kaynak güncellenirse istenmeyen kod çalışabilir.",
      fix:
        "Kullandığınız harici eklentileri değişken etiketler yerine değiştirilemez tam sürüm kimliğine sabitleyin.",
    },
    "WFG-002": {
      title: "Yetkili Bağlamda Güvensiz Kod İndirme",
      shortDesc: "Dışarıdan gelen değişiklik isteği kodunun yüksek yetkiyle çalıştırılması",
      problem:
        "Yüksek yetkili tetikleyici altında dışarıdan gelen kod indiriliyor; bu durum gizli anahtarların sızmasına yol açabilir.",
      fix:
        "Dışarıdan gelen kodları incelemek için kısıtlı yetkili standart tetikleyiciyi kullanın.",
    },
    "WFG-003": {
      title: "Doğrudan Komut Enjeksiyonu Riski",
      shortDesc: "Kullanıcı kaynaklı başlık veya yorum metinlerinin doğrudan komuta yazılması",
      problem:
        "Dışarıdan değiştirilebilen başlık veya yorum metinleri doğrudan komut içine yerleştirilmiş.",
      fix:
        "Bu değerleri doğrudan komut içine yazmak yerine önce güvenli bir ortam değişkenine aktarın.",
    },
    "WFG-004": {
      title: "Aşırı Geniş veya Tanımsız Erişim Yetkisi",
      shortDesc: "Otomasyon belirtecine gereğinden fazla yazma yetkisi verilmesi",
      problem:
        "İş akışının erişim izinleri kısıtlanmamış; bir adım ele geçirilirse depoda yetkisiz değişiklik yapılabilir.",
      fix:
        "Varsayılan olarak yalnızca okuma izni verin ve sadece gereken adımlara kısıtlı yazma izni tanıyın.",
    },
    "WFG-005": {
      title: "Özel Sunucu Üzerinde Çalıştırma Riski",
      shortDesc: "Paylaşılan veya şirket içi özel sunucuların dış tetikleyicilere açılması",
      problem:
        "Görev paylaşılan özel bir sunucuda çalışıyor; önceki çalıştırmalardan kalan veriler risk oluşturabilir.",
      fix:
        "Dış tetikleyicilerde tek kullanımlık bulut ortamlarını tercih edin veya özel sunucuları izole edin.",
    },
    "WFG-006": {
      title: "Doğrulanmamış Çıktı Dosyası Kullanımı",
      shortDesc: "Önceki çalışmadan gelen dosyaların yetkili akışta doğrudan işlenmesi",
      problem:
        "Yüksek yetkili iş akışı, daha düşük yetkili bir çalışmadan gelen dosyaları doğrulamadan indiriyor.",
      fix:
        "İndirilen dosyaların kaynağını doğrulayın ve içlerinden doğrudan komut çalıştırmayın.",
    },
    "WFG-007": {
      title: "İnternetten İndirilen Betiğin Doğrudan Çalıştırılması",
      shortDesc: "Bütünlük doğrulaması yapılmadan uzak betik çalıştırılması",
      problem:
        "Uzak adresten indirilen dosya doğrulanmadan doğrudan çalıştırılıyor.",
      fix:
        "Dosyayı önce indirin, bütünlük doğrulamasını yapın ve sonrasında çalıştırın.",
    },
    "WFG-008": {
      title: "Yüksek Yetkili Konteyner Kullanımı",
      shortDesc: "Konteyner izolasyonunu kaldıran ayar veya soket paylaşımı",
      problem:
        "Konteyner tam yetkili modda başlatılmış veya ana makine soketine bağlanmış.",
      fix:
        "Tam yetkili çalıştırma ayarlarını kaldırın ve ana makine soketini paylaşmayın.",
    },
    "WFG-009": {
      title: "Gizli Anahtar Sızıntısı Riski",
      shortDesc: "Gizli anahtarların çıktıya yazdırılması veya adres içinde kullanılması",
      problem:
        "Gizli bir anahtarın kayıt çıktısına yansımasına veya web adresi içinde görünmesine yol açabilecek bir kullanım tespit edildi.",
      fix:
        "Gizli bilgileri ekrana yazdırmaktan ve hata izlerini açık bırakmaktan kaçının.",
    },
    "WFG-010": {
      title: "Zaman Aşımı Sınırının Eksik Olması",
      shortDesc: "Görevin takılı kalmasına karşı süre sınırı konulmaması",
      problem:
        "Görev için süre sınırı belirlenmemiş; işlem takılı kalırsa saatlerce kaynak tüketebilir.",
      fix:
        "Her görev için beklenen çalışma süresine uygun makul bir zaman aşımı sınırı ekleyin.",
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

  function shortFileName(filePath) {
    const parts = String(filePath).split("/");
    return parts[parts.length - 1] || filePath;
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
      els.repoCards.appendChild(
        createTextEl(
          "div",
          "empty-state",
          "GitHub depoları kontrol ediliyor, lütfen bekleyin...",
        ),
      );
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
    els.btnFetchRepos.disabled = true;
    els.btnFetchRepos.textContent = "Yükleniyor...";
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
      els.btnFetchRepos.disabled = false;
      els.btnFetchRepos.textContent = "Listeyi Yenile";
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
    for (const group of groups) {
      const prose = RULE_PROSE_TR[group.rule_id] || {
        title: group.title,
        problem: group.message,
        fix: group.remediation,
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
      summary.textContent = "Nasıl düzeltilir?";
      const solutionEl = createTextEl("div", "finding-solution", prose.fix);
      details.append(summary, solutionEl);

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
