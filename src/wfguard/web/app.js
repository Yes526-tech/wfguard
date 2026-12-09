(() => {
  "use strict";

  const RULE_PROSE_TR = {
    "WFG-001": {
      title: "Sabitlenmemiş Harici Eylem Sürümü",
      shortDesc: "Değişken etiketler yerine sabit sürüm kimliği kullanılmaması",
      problem:
        "İş akışında dışarıdan kullanılan bir eklenti sabit bir sürüm kimliğine bağlanmamış. Üçüncü taraf kaynak güncellenirse veya ele geçirilirse projenize izinsiz kod sızabilir.",
      fix:
        "Harici eklentileri ve çağrılan iş akışlarını sabit ve değiştirilemez tam sürüm kimliğine bağlayın.",
    },
    "WFG-002": {
      title: "Yetkili Bağlamda Güvensiz Kod İndirme",
      shortDesc: "Dışarıdan gelen değişiklik isteği kodunun yüksek yetkiyle çalıştırılması",
      problem:
        "Yüksek yetkilere sahip bir tetikleyici altında dışarıdan gelen değişiklik isteğinin kodu indiriliyor. Bu durum gizli anahtarların sızmasına ve deponun ele geçirilmesine yol açabilir.",
      fix:
        "Dışarıdan gelen kodları incelemek için kısıtlı yetkili standart tetikleyici kullanın veya dış dalı yüksek yetkili akışta indirmeyin.",
    },
    "WFG-003": {
      title: "Doğrudan Komut Enjeksiyonu Riski",
      shortDesc: "Kullanıcı kaynaklı başlık veya yorum metinlerinin doğrudan komuta yazılması",
      problem:
        "Başlık, yorum veya dal adı gibi dışarıdan değiştirilebilen bir metin doğrudan çalıştırılan komutun içine yerleştirilmiş. Kötü niyetli biri özel karakterlerle sistemde ek komut çalıştırabilir.",
      fix:
        "Dış kaynaklı değerleri doğrudan komut satırına yazmak yerine önce güvenli bir ortam değişkenine aktarın ve tırnak içinde kullanın.",
    },
    "WFG-004": {
      title: "Aşırı Geniş veya Tanımsız Erişim Yetkisi",
      shortDesc: "Otomasyon belirtecine gereğinden fazla yazma yetkisi verilmesi",
      problem:
        "İş akışı için erişim izinleri kısıtlanmamış veya tüm yazma yetkileri açık bırakılmış. Herhangi bir adım ele geçirilirse saldırgan depoda değişiklik yapabilir.",
      fix:
        "En az yetki ilkesini uygulayarak varsayılan olarak yalnızca okuma izni verin ve sadece gereken adımlara kısıtlı yazma izni tanıyın.",
    },
    "WFG-005": {
      title: "Özel Sunucu Üzerinde Çalıştırma Riski",
      shortDesc: "Paylaşılan veya şirket içi özel sunucuların dış tetikleyicilere açılması",
      problem:
        "Bu görev özel bir sunucu üzerinde çalışıyor. Önceki çalıştırmalardan kalan dosyalar veya iç ağ erişimi, dışarıdan tetiklenen olaylarda güvenlik açığı oluşturabilir.",
      fix:
        "Dışarıdan tetiklenebilen akışlarda tek kullanımlık standart bulut ortamlarını tercih edin veya özel sunucuları sıkı onay duvarı arkasında izole edin.",
    },
    "WFG-006": {
      title: "Doğrulanmamış Çıktı Dosyası Kullanımı",
      shortDesc: "Önceki çalışmadan gelen dosyaların yetkili akışta doğrudan işlenmesi",
      problem:
        "Yüksek yetkili bir iş akışı, daha düşük yetkili bir çalışmadan gelen dosyaları indiriyor. İndirilen içerik manipüle edilmiş olabilir.",
      fix:
        "İndirilen dosyaların kaynağını doğrulayın, bu dosyaları güvenilmeyen veri olarak ele alın ve içlerinden doğrudan komut çalıştırmayın.",
    },
    "WFG-007": {
      title: "İnternetten İndirilen Betiğin Doğrudan Çalıştırılması",
      shortDesc: "Bütünlük doğrulaması yapılmadan uzak betik çalıştırılması",
      problem:
        "Uzak bir adresten indirilen betik, içerik kontrolü veya doğrulama yapılmadan doğrudan çalıştırılıyor. Uzak sunucu değişirse zararlı kod çalışabilir.",
      fix:
        "Dosyayı önce indirin, imza veya özet doğrulamasını yapın ve yalnızca doğrulandıktan sonra çalıştırın.",
    },
    "WFG-008": {
      title: "Yüksek Yetkili Konteyner Kullanımı",
      shortDesc: "Konteyner izolasyonunu kaldıran ayar veya soket paylaşımı",
      problem:
        "Konteyner tam yetkili modda başlatılmış veya ana makine soketine bağlanmış. Bu durum konteyner içinden ana sunucuya sıçrama riski taşır.",
      fix:
        "Tam yetkili çalıştırma seçeneklerini kaldırın ve ana makine soketini konteyner içine bağlamayın.",
    },
    "WFG-009": {
      title: "Gizli Anahtar Sızıntısı Riski",
      shortDesc: "Gizli anahtarların çıktıya yazdırılması veya adres içinde kullanılması",
      problem:
        "Gizli bir anahtarın log çıktısına yansımasına veya web adresinin açık bir parçası olarak iletilmesine yol açabilecek bir kullanım tespit edildi.",
      fix:
        "Gizli bilgileri ekrana yazdırmaktan ve hata ayıklama izlerini açık bırakmaktan kaçının; gizli anahtarları yalnızca güvenli başlıklar üzerinden iletin.",
    },
    "WFG-010": {
      title: "Zaman Aşımı Sınırının Eksik Olması",
      shortDesc: "Görevin takılı kalmasına karşı süre sınırı konulmaması",
      problem:
        "Görev için bir süre sınırı belirlenmemiş. Takılan bir işlem veya kötüye kullanım durumunda çalıştırma süresi saatlerce kaynak tüketebilir.",
      fix:
        "Her görev için beklenen çalışma süresine uygun makul bir zaman aşımı sınırı tanımlayın.",
    },
  };

  const SEVERITY_LABELS_TR = {
    critical: "Kritik",
    high: "Yüksek",
    medium: "Orta",
    low: "Düşük",
    info: "Bilgi",
  };

  const SAMPLE_VULNERABLE_YAML = [
    "name: Örnek Denetim",
    "on:",
    "  pull_request_target:",
    "    types: [opened]",
    "permissions: write-all",
    "jobs:",
    "  build:",
    "    runs-on: ubuntu-latest",
    "    steps:",
    "      - uses: actions/checkout@v4",
    "        with:",
    "          ref: ${{ github.event.pull_request.head.sha }}",
    "      - run: echo \"Başlık: ${{ github.event.pull_request.title }}\"",
  ].join("\n");

  const state = {
    currentStep: 1,
    maxReachedStep: 1,
    mode: null,
    targetLabel: "",
    failOn: "high",
    ignoredRules: new Set(),
    severityFilter: "all",
    lastScan: null,
    repos: [],
  };

  const els = {
    githubBadge: document.getElementById("github-badge"),
    cardGithubMeta: document.getElementById("card-github-meta"),
    noticeBanner: document.getElementById("notice-banner"),
    errorBanner: document.getElementById("error-banner"),
    step2Title: document.getElementById("step2-title"),
    step2Desc: document.getElementById("step2-desc"),
    targetGithubPanel: document.getElementById("target-github-panel"),
    targetPathPanel: document.getElementById("target-path-panel"),
    targetPastePanel: document.getElementById("target-paste-panel"),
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
    inputPath: document.getElementById("input-path"),
    btnConfirmPath: document.getElementById("btn-confirm-path"),
    inputYaml: document.getElementById("input-yaml"),
    btnFillSampleYaml: document.getElementById("btn-fill-sample-yaml"),
    btnConfirmPaste: document.getElementById("btn-confirm-paste"),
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
        navBtn.classList.toggle("completed", n < stepNum || (n < state.maxReachedStep && n !== stepNum));
        navBtn.disabled = n > state.maxReachedStep;
      }
    });

    if (stepNum === 3 && state.targetLabel) {
      els.step3TargetSubtitle.textContent =
        "Seçilen hedef (" + state.targetLabel + ") için hassasiyeti ve hariç tutulacak kontrolleri belirleyin.";
    }
  }

  function selectMode(mode) {
    state.mode = mode;
    showNotice("");
    showError("");

    document.querySelectorAll("[data-choose-mode]").forEach((card) => {
      card.classList.toggle("selected", card.dataset.chooseMode === mode);
    });

    els.targetGithubPanel.classList.toggle("hidden", mode !== "github");
    els.targetPathPanel.classList.toggle("hidden", mode !== "path");
    els.targetPastePanel.classList.toggle("hidden", mode !== "paste");

    if (mode === "github") {
      els.step2Title.textContent = "GitHub deposunu seçin";
      els.step2Desc.textContent = "Listeden bir depoya tıkladığınızda otomatik olarak ayarlara geçilir.";
    } else if (mode === "path") {
      els.step2Title.textContent = "Yerel hedefi seçin";
      els.step2Desc.textContent = "Hazır senaryolardan birine tıklayın veya özel bir klasör yolu yazın.";
    } else {
      els.step2Title.textContent = "İş akışı içeriğini girin";
      els.step2Desc.textContent = "İçeriği yapıştırıp Devam Et butonuna tıkladığınızda ayarlara geçilir.";
    }

    goToStep(2);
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

    if (filtered.length === 0) {
      els.repoCards.appendChild(
        createTextEl(
          "div",
          "empty-state",
          state.repos.length === 0
            ? "Depo listesi boş veya GitHub bağlantısı kurulamadı."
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
        state.targetLabel = repo.full_name;
        renderRepoCards();
        showError("");
        goToStep(3);
      });
      els.repoCards.appendChild(btn);
    }
  }

  async function refreshGithubStatusAndRepos() {
    els.githubBadge.textContent = "Bağlanıyor...";
    els.cardGithubMeta.textContent = "Bağlantı kontrol ediliyor...";
    try {
      const statusResp = await fetch("/api/github/status", { headers: authHeaders() });
      const statusData = await statusResp.json();
      if (!statusResp.ok || !statusData.connected) {
        els.githubBadge.textContent = "GitHub bağlı değil";
        els.cardGithubMeta.textContent = "Erişim anahtarı girerek veya açık depo adıyla kullanabilirsiniz";
        if (statusData.error) {
          showError(statusData.error);
        }
        return;
      }

      els.githubBadge.textContent = "Bağlı hesap: " + statusData.user;

      const reposResp = await fetch("/api/github/repos", { headers: authHeaders() });
      const reposData = await reposResp.json();
      if (!reposResp.ok) {
        els.cardGithubMeta.textContent = "Depolar yüklenemedi";
        showError(reposData.error || "Depo listesi alınamadı.");
        return;
      }

      state.repos = reposData.repos || [];
      els.cardGithubMeta.textContent = state.repos.length + " taranabilir depo hazır";
      renderRepoCards();
    } catch {
      els.githubBadge.textContent = "Bağlantı hatası";
      els.cardGithubMeta.textContent = "GitHub bağlantısı kurulamadı";
      showError("GitHub durumu alınamadı.");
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

  function renderFindings() {
    const report = state.lastScan ? state.lastScan.report : null;
    const allFindings = report && Array.isArray(report.findings) ? report.findings : [];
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
          "Bu hedefte incelenecek bir iş akışı dosyası bulunamadı.";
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

    for (const f of filtered) {
      const prose = RULE_PROSE_TR[f.rule_id] || {
        title: f.title,
        problem: f.message,
        fix: f.remediation,
      };
      const sevLabel = SEVERITY_LABELS_TR[f.severity] || f.severity;

      const card = document.createElement("article");
      card.className = "finding-card";

      const head = document.createElement("div");
      head.className = "finding-card-head";

      const titleGroup = document.createElement("div");
      titleGroup.className = "finding-card-title-group";
      titleGroup.appendChild(createTextEl("span", "sev-pill sev-" + f.severity, sevLabel));
      titleGroup.appendChild(createTextEl("span", "finding-card-title", prose.title));

      const cleanFile = f.file_path === "<pasted-workflow.yml>"
        ? "Yapıştırılan İçerik"
        : f.file_path;
      const loc = createTextEl(
        "span",
        "finding-location",
        "Dosya: " + cleanFile + " · Satır " + f.line,
      );

      head.append(titleGroup, loc);

      const problemEl = createTextEl("div", "finding-problem", prose.problem);
      const solutionEl = createTextEl(
        "div",
        "finding-solution",
        "Önerilen Çözüm: " + prose.fix,
      );

      card.append(head, problemEl, solutionEl);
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

    els.reportTitle.textContent = (state.targetLabel || "Seçilen Hedef") + " Denetim Özeti";

    if (summary.files_scanned === 0) {
      setStatus("Dosya Bulunamadı", "idle");
      els.reportSubtitle.textContent = "Seçilen hedefte taranacak bir iş akışı dosyası yer almıyor.";
      showNotice(
        "Seçilen depoda veya klasörde taranacak iş akışı dosyası bulunamadı. Başka bir hedef seçerek yeni bir denetim başlatabilirsiniz.",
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
    const payload = {
      fail_on: state.failOn,
      ignore: Array.from(state.ignoredRules).sort().join(","),
    };

    if (state.mode === "github") {
      const repoName = els.inputGithubRepo.value.trim();
      if (!repoName) {
        showError("Lütfen listeden bir depo seçin veya depo adını yazın.");
        goToStep(2);
        return;
      }
      payload.github_repo = repoName;
      const refVal = els.inputGithubRef.value.trim();
      if (refVal) {
        payload.ref = refVal;
      }
    } else if (state.mode === "paste") {
      const yamlText = els.inputYaml.value;
      if (!yamlText.trim()) {
        showError("Lütfen denetlenecek içeriği yapıştırın.");
        goToStep(2);
        return;
      }
      payload.yaml_content = yamlText;
    } else {
      payload.path = els.inputPath.value.trim() || ".";
    }

    showNotice("");
    showError("");
    els.btnRunScan.disabled = true;
    els.btnRunScan.textContent = "Denetleniyor...";
    goToStep(4);
    els.reportTitle.textContent = (state.targetLabel || "Hedef") + " Denetleniyor";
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
    state.mode = null;
    state.targetLabel = "";
    state.maxReachedStep = 1;
    showNotice("");
    showError("");
    document.querySelectorAll("[data-choose-mode]").forEach((c) => c.classList.remove("selected"));
    goToStep(1);
  }

  document.querySelectorAll("[data-choose-mode]").forEach((card) => {
    card.addEventListener("click", () => selectMode(card.dataset.chooseMode));
  });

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

  els.inputRepoSearch.addEventListener("input", renderRepoCards);
  els.btnFetchRepos.addEventListener("click", refreshGithubStatusAndRepos);
  els.btnApplyToken.addEventListener("click", refreshGithubStatusAndRepos);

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
    goToStep(3);
  });

  document.querySelectorAll("[data-quick-path]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const pathVal = btn.dataset.quickPath;
      const titleNode = btn.querySelector(".quick-title");
      els.inputPath.value = pathVal;
      state.targetLabel = titleNode ? titleNode.textContent : pathVal;
      showError("");
      goToStep(3);
    });
  });

  els.btnConfirmPath.addEventListener("click", () => {
    const pathVal = els.inputPath.value.trim() || ".";
    els.inputPath.value = pathVal;
    state.targetLabel = pathVal === "." ? "Mevcut Proje Klasörü" : pathVal;
    showError("");
    goToStep(3);
  });

  els.btnFillSampleYaml.addEventListener("click", () => {
    els.inputYaml.value = SAMPLE_VULNERABLE_YAML;
  });

  els.btnConfirmPaste.addEventListener("click", () => {
    if (!els.inputYaml.value.trim()) {
      showError("Devam etmek için denetlenecek içeriği yapıştırın.");
      return;
    }
    showError("");
    state.targetLabel = "Yapıştırılan İçerik";
    goToStep(3);
  });

  document.querySelectorAll("[data-fail-on]").forEach((card) => {
    card.addEventListener("click", () => {
      state.failOn = card.dataset.failOn;
      document.querySelectorAll("[data-fail-on]").forEach((c) => {
        c.classList.toggle("active", c === card);
      });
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
  goToStep(1);
})();
