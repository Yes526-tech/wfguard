(() => {
  "use strict";

  const RULE_DESCRIPTIONS_TR = {
    "WFG-001": "Action surumu commit SHA ile sabitlenmemis (or. @v4 veya @main kullanimi)",
    "WFG-002": "pull_request_target tetikleyicisinde guvensiz PR kodunun indirilmesi",
    "WFG-003": "run komutlari icinde kullanici kaynakli veriden komut enjeksiyonu riski",
    "WFG-004": "Asiri genis veya tanimsiz GITHUB_TOKEN izinleri",
    "WFG-005": "Self-hosted (ozel sunucu) runner kullanimindan dogan riskler",
    "WFG-006": "workflow_run icinde dogrulanmamis artifact kullanimi",
    "WFG-007": "Internetten indirilen script'in dogrudan shell'de calistirilmasi",
    "WFG-008": "Yetkili (privileged) konteyner veya Docker socket baglantisi",
    "WFG-009": "Loglarda veya URL'lerde secret (gizli anahtar) sizintisi riski",
    "WFG-010": "Job icin zaman asimi (timeout-minutes) tanimlanmamis",
  };

  const FAIL_ON_LABELS_TR = {
    none: "Sadece Raporla",
    critical: "Sadece Kritik",
    high: "Yuksek ve Kritik",
    medium: "Orta ve Ustu",
    low: "Dusuk ve Ustu",
    info: "En Kati Mod",
  };

  const MODE_LABELS_TR = {
    github: "GitHub Reposu",
    path: "Yerel Dosya / Klasor",
    paste: "YAML Yapistir",
  };

  const SAMPLE_VULNERABLE_YAML = [
    "name: Demo CI",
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
    "      - run: echo \"PR: ${{ github.event.pull_request.title }}\"",
  ].join("\n");

  const state = {
    currentStep: 1,
    maxReachedStep: 1,
    mode: null,
    targetLabel: "-",
    failOn: "high",
    ignoredRules: new Set(),
    activeView: "findings",
    severityFilter: "all",
    lastScan: null,
    repos: [],
    rulesLoaded: false,
  };

  const els = {
    githubBadge: document.getElementById("github-badge"),
    workspaceBadge: document.getElementById("workspace-badge"),
    cardGithubMeta: document.getElementById("card-github-meta"),
    btnOpenRules: document.getElementById("btn-open-rules"),
    btnResetWizard: document.getElementById("btn-reset-wizard"),
    crumbMode: document.getElementById("crumb-mode"),
    crumbTarget: document.getElementById("crumb-target"),
    crumbFailOn: document.getElementById("crumb-failon"),
    crumbIgnore: document.getElementById("crumb-ignore"),
    noticeBanner: document.getElementById("notice-banner"),
    errorBanner: document.getElementById("error-banner"),
    step2Title: document.getElementById("step2-title"),
    step2Desc: document.getElementById("step2-desc"),
    targetGithubPanel: document.getElementById("target-github-panel"),
    targetPathPanel: document.getElementById("target-path-panel"),
    targetPastePanel: document.getElementById("target-paste-panel"),
    inputRepoSearch: document.getElementById("input-repo-search"),
    inputGithubToken: document.getElementById("input-github-token"),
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
    ignoreOptions: document.getElementById("ignore-options"),
    btnIgnoreClear: document.getElementById("btn-ignore-clear"),
    btnRunScan: document.getElementById("btn-run-scan"),
    btnNewScan: document.getElementById("btn-new-scan"),
    btnCopyCmd: document.getElementById("btn-copy-cmd"),
    btnDownloadJson: document.getElementById("btn-download-json"),
    btnDownloadSarif: document.getElementById("btn-download-sarif"),
    executedCommand: document.getElementById("executed-command"),
    statusBadge: document.getElementById("status-badge"),
    kpiFiles: document.getElementById("kpi-files"),
    kpiTotal: document.getElementById("kpi-total"),
    kpiCritHigh: document.getElementById("kpi-crit-high"),
    kpiSuppressed: document.getElementById("kpi-suppressed"),
    kpiExit: document.getElementById("kpi-exit"),
    findingsEmpty: document.getElementById("findings-empty"),
    findingsTable: document.getElementById("findings-table"),
    findingsTbody: document.getElementById("findings-tbody"),
    terminalPre: document.getElementById("terminal-pre"),
    jsonPre: document.getElementById("json-pre"),
    sarifPre: document.getElementById("sarif-pre"),
    rulesTbody: document.getElementById("rules-tbody"),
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

  function updateSummaryCrumbs() {
    els.crumbMode.textContent = state.mode ? MODE_LABELS_TR[state.mode] : "Secilmedi";
    els.crumbTarget.textContent = state.targetLabel || "-";
    els.crumbFailOn.textContent = FAIL_ON_LABELS_TR[state.failOn] || state.failOn;
    els.crumbIgnore.textContent = state.ignoredRules.size === 0
      ? "Yok"
      : Array.from(state.ignoredRules).sort().join(", ");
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

    updateSummaryCrumbs();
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
      els.step2Title.textContent = "GitHub reposunu sec";
      els.step2Desc.textContent = "Listeden bir repoya tikladiginda otomatik olarak kural ayarlarina gecilir.";
    } else if (mode === "path") {
      els.step2Title.textContent = "Yerel hedef yolu sec";
      els.step2Desc.textContent = "Hazir senaryolardan birine tikla veya ozel klasor/dosya yolu yaz.";
    } else {
      els.step2Title.textContent = "Workflow YAML kodunu gir";
      els.step2Desc.textContent = "Kodu yapistirip Devam Et dediginde kural secim ekranina gecilir.";
    }

    goToStep(2);
  }

  function setView(viewName) {
    state.activeView = viewName;
    document.querySelectorAll(".view-tab").forEach((tab) => {
      tab.classList.toggle("active", tab.dataset.view === viewName);
    });
    ["findings", "terminal", "json", "sarif", "rules"].forEach((name) => {
      const node = document.getElementById("view-" + name);
      if (node) {
        node.classList.toggle("hidden", name !== viewName);
      }
    });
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
            ? "Repo listesi bos veya GitHub baglantisi kurulamadi."
            : "Aramaya uyan repo bulunamadi.",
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

      const meta = document.createElement("div");
      meta.className = "repo-item-meta";
      meta.appendChild(createTextEl("span", "", repo.private ? "private" : "public"));
      meta.appendChild(createTextEl("span", "", "branch: " + repo.default_branch));
      btn.appendChild(meta);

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
    els.githubBadge.textContent = "GitHub: baglaniyor...";
    els.cardGithubMeta.textContent = "Baglanti kontrol ediliyor...";
    try {
      const statusResp = await fetch("/api/github/status", { headers: authHeaders() });
      const statusData = await statusResp.json();
      if (!statusResp.ok || !statusData.connected) {
        els.githubBadge.textContent = "GitHub: bagli degil";
        els.cardGithubMeta.textContent = "Token girerek veya acik repo yazarak kullanabilirsin";
        if (statusData.error) {
          showError(statusData.error);
        }
        return;
      }

      els.githubBadge.textContent = "GitHub: " + statusData.user + " (" + statusData.source + ")";

      const reposResp = await fetch("/api/github/repos", { headers: authHeaders() });
      const reposData = await reposResp.json();
      if (!reposResp.ok) {
        els.cardGithubMeta.textContent = "Repolar yuklenemedi";
        showError(reposData.error || "Repolar cekilemedi.");
        return;
      }

      state.repos = reposData.repos || [];
      els.cardGithubMeta.textContent = state.repos.length + " repo erisime hazir";
      renderRepoCards();
    } catch (err) {
      els.githubBadge.textContent = "GitHub: baglanti hatasi";
      els.cardGithubMeta.textContent = "Baglanti hatasi";
      showError("GitHub durumu alinamadi: " + err.message);
    }
  }

  function renderIgnoreChecklist(rules) {
    els.ignoreOptions.textContent = "";
    for (const r of rules) {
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
        updateSummaryCrumbs();
      });

      const body = document.createElement("div");
      body.className = "ignore-option-body";

      const top = document.createElement("div");
      top.className = "ignore-option-top";
      top.appendChild(createTextEl("span", "ignore-option-id", r.rule_id));
      top.appendChild(createTextEl("span", "sev-pill sev-" + r.severity, r.severity));

      const descText = RULE_DESCRIPTIONS_TR[r.rule_id] || r.title;
      const desc = createTextEl("span", "ignore-option-desc", descText);

      body.append(top, desc);
      label.append(checkbox, body);
      els.ignoreOptions.appendChild(label);
    }
  }

  async function loadRules() {
    try {
      const resp = await fetch("/api/rules");
      const data = await resp.json();
      const rules = data.rules || [];
      renderIgnoreChecklist(rules);

      els.rulesTbody.textContent = "";
      for (const r of rules) {
        const tr = document.createElement("tr");
        const tdId = createTextEl("td", "mono-cell", r.rule_id);
        const tdSev = document.createElement("td");
        tdSev.appendChild(createTextEl("span", "sev-pill sev-" + r.severity, r.severity));
        const tdCwe = createTextEl("td", "mono-cell", r.cwe);
        const tdDesc = document.createElement("td");
        const trSummary = RULE_DESCRIPTIONS_TR[r.rule_id] || r.title;
        tdDesc.appendChild(createTextEl("div", "finding-msg", trSummary));
        tdDesc.appendChild(
          createTextEl("div", "finding-fix", r.description + " Cozum: " + r.remediation),
        );
        tr.append(tdId, tdSev, tdCwe, tdDesc);
        els.rulesTbody.appendChild(tr);
      }
      state.rulesLoaded = true;
    } catch (err) {
      showError("Kurallar yuklenemedi: " + err.message);
    }
  }

  function renderFindings() {
    const report = state.lastScan ? state.lastScan.report : null;
    const allFindings = report && Array.isArray(report.findings) ? report.findings : [];
    const filtered = state.severityFilter === "all"
      ? allFindings
      : allFindings.filter((f) => f.severity === state.severityFilter);

    els.findingsTbody.textContent = "";

    if (!state.lastScan) {
      els.findingsEmpty.textContent = "Tarama sonuclari burada gorunecek.";
      els.findingsEmpty.classList.remove("hidden");
      els.findingsTable.classList.add("hidden");
      return;
    }

    if (filtered.length === 0) {
      els.findingsEmpty.textContent = allFindings.length === 0
        ? "Tarama tamamlandi: guvenlik bulgusu tespit edilmedi."
        : "Secilen seviye filtresine uyan bulgu yok.";
      els.findingsEmpty.classList.remove("hidden");
      els.findingsTable.classList.add("hidden");
      return;
    }

    els.findingsEmpty.classList.add("hidden");
    els.findingsTable.classList.remove("hidden");

    for (const f of filtered) {
      const tr = document.createElement("tr");

      const tdSev = document.createElement("td");
      tdSev.appendChild(createTextEl("span", "sev-pill sev-" + f.severity, f.severity));

      const tdRule = document.createElement("td");
      tdRule.className = "mono-cell";
      tdRule.appendChild(createTextEl("strong", "", f.rule_id));
      tdRule.appendChild(createTextEl("span", "sub-meta", f.cwe));

      const tdLoc = document.createElement("td");
      tdLoc.className = "mono-cell";
      tdLoc.textContent = f.file_path;
      tdLoc.appendChild(createTextEl("span", "sub-meta", "Satir " + f.line + ":" + f.column));

      const tdDetail = document.createElement("td");
      tdDetail.appendChild(createTextEl("div", "finding-msg", f.message));
      if (f.snippet) {
        tdDetail.appendChild(createTextEl("div", "finding-snippet", f.snippet));
      }
      tdDetail.appendChild(createTextEl("div", "finding-fix", "Cozum: " + f.remediation));

      tr.append(tdSev, tdRule, tdLoc, tdDetail);
      els.findingsTbody.appendChild(tr);
    }
  }

  function renderScanResult(data) {
    state.lastScan = data;
    const summary = data.report.summary;
    const bySev = summary.by_severity || {};
    const critHigh = (bySev.critical || 0) + (bySev.high || 0);

    els.executedCommand.textContent = data.command;
    els.kpiFiles.textContent = String(summary.files_scanned);
    els.kpiTotal.textContent = String(summary.total_findings);
    els.kpiCritHigh.textContent = String(critHigh);
    els.kpiSuppressed.textContent = String(summary.suppressed);
    els.kpiExit.textContent = String(data.exit_code);

    if (data.exit_code === 0) {
      setStatus("Temiz (Exit 0)", "ok");
    } else if (data.exit_code === 1) {
      setStatus("Bulgu Var (Exit 1)", "warn");
    } else {
      setStatus("Hata (Exit " + data.exit_code + ")", "err");
    }

    showNotice(data.notice || "");

    const errors = data.report.errors || [];
    if (errors.length > 0) {
      showError(errors.map((e) => e.file_path + ": " + e.error).join(" | "));
    } else {
      showError("");
    }

    els.terminalPre.textContent = data.terminal_output || "Cikti yok.";
    els.jsonPre.textContent = JSON.stringify(data.report, null, 2);
    els.sarifPre.textContent = data.sarif_output || "SARIF uretilemedi.";

    els.btnDownloadJson.disabled = false;
    els.btnDownloadSarif.disabled = !data.sarif_output;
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
        showError("Lutfen listeden bir GitHub reposu secin veya owner/repo girin.");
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
        showError("Lutfen taranacak YAML icerigini yapistirin.");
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
    els.btnRunScan.textContent = "Tarama Calisiyor...";
    goToStep(4);
    setView("findings");
    setStatus("Calisiyor...", "running");

    try {
      const resp = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify(payload),
      });
      const data = await resp.json();
      if (data.command) {
        els.executedCommand.textContent = data.command;
      }
      if (!resp.ok) {
        setStatus("Hata (Exit " + (data.exit_code ?? resp.status) + ")", "err");
        showError(data.error || "Tarama sirasinda hata olustu.");
        return;
      }
      renderScanResult(data);
    } catch (err) {
      setStatus("Baglanti Hatasi", "err");
      showError("Sunucuya ulasilamadi: " + err.message);
    } finally {
      els.btnRunScan.disabled = false;
      els.btnRunScan.textContent = "Taramayi Baslat";
    }
  }

  function downloadText(filename, text, mimeType) {
    const blob = new Blob([text], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  async function initHealth() {
    try {
      const resp = await fetch("/api/health");
      const data = await resp.json();
      els.workspaceBadge.textContent = "Workspace: " + data.workspace;
    } catch {
      els.workspaceBadge.textContent = "Workspace: baglanti yok";
    }
  }

  function resetWizard() {
    state.mode = null;
    state.targetLabel = "-";
    state.maxReachedStep = 1;
    showNotice("");
    showError("");
    document.querySelectorAll("[data-choose-mode]").forEach((c) => c.classList.remove("selected"));
    goToStep(1);
  }

  // Event bindings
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

  els.btnConfirmGithub.addEventListener("click", () => {
    const repo = els.inputGithubRepo.value.trim();
    if (!repo) {
      showError("Lutfen listeden bir repo secin veya owner/repo girin.");
      return;
    }
    showError("");
    const refVal = els.inputGithubRef.value.trim();
    state.targetLabel = refVal ? repo + "@" + refVal : repo;
    goToStep(3);
  });

  document.querySelectorAll("[data-quick-path]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const pathVal = btn.dataset.quickPath;
      els.inputPath.value = pathVal;
      state.targetLabel = pathVal;
      showError("");
      goToStep(3);
    });
  });

  els.btnConfirmPath.addEventListener("click", () => {
    const pathVal = els.inputPath.value.trim() || ".";
    els.inputPath.value = pathVal;
    state.targetLabel = pathVal;
    showError("");
    goToStep(3);
  });

  els.btnFillSampleYaml.addEventListener("click", () => {
    els.inputYaml.value = SAMPLE_VULNERABLE_YAML;
  });

  els.btnConfirmPaste.addEventListener("click", () => {
    if (!els.inputYaml.value.trim()) {
      showError("Devam etmek icin YAML icerigi yapistirin.");
      return;
    }
    showError("");
    state.targetLabel = "<yapistirilan YAML>";
    goToStep(3);
  });

  document.querySelectorAll("[data-fail-on]").forEach((card) => {
    card.addEventListener("click", () => {
      state.failOn = card.dataset.failOn;
      document.querySelectorAll("[data-fail-on]").forEach((c) => {
        c.classList.toggle("active", c === card);
      });
      updateSummaryCrumbs();
    });
  });

  els.btnIgnoreClear.addEventListener("click", () => {
    state.ignoredRules.clear();
    els.ignoreOptions.querySelectorAll("input[type='checkbox']").forEach((cb) => {
      cb.checked = false;
    });
    updateSummaryCrumbs();
  });

  els.btnRunScan.addEventListener("click", runScan);
  els.btnResetWizard.addEventListener("click", resetWizard);
  els.btnNewScan.addEventListener("click", resetWizard);

  els.btnOpenRules.addEventListener("click", () => {
    state.maxReachedStep = 4;
    goToStep(4);
    setView("rules");
  });

  document.querySelectorAll(".view-tab").forEach((tab) => {
    tab.addEventListener("click", () => setView(tab.dataset.view));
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

  els.btnCopyCmd.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(els.executedCommand.textContent);
      els.btnCopyCmd.textContent = "Kopyalandi";
      setTimeout(() => {
        els.btnCopyCmd.textContent = "Komutu Kopyala";
      }, 1500);
    } catch {
      showError("Pano erisimi tarayici tarafindan engellendi.");
    }
  });

  els.btnDownloadJson.addEventListener("click", () => {
    if (!state.lastScan) return;
    downloadText(
      "wfguard-report.json",
      JSON.stringify(state.lastScan.report, null, 2),
      "application/json",
    );
  });

  els.btnDownloadSarif.addEventListener("click", () => {
    if (!state.lastScan || !state.lastScan.sarif_output) return;
    downloadText(
      "wfguard-results.sarif",
      state.lastScan.sarif_output,
      "application/sarif+json",
    );
  });

  initHealth();
  loadRules();
  refreshGithubStatusAndRepos();
  goToStep(1);
})();
