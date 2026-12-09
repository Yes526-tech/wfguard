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

  const state = {
    mode: "github",
    activeView: "findings",
    severityFilter: "all",
    lastScan: null,
    rulesLoaded: false,
    repos: [],
    ignoredRules: new Set(),
  };

  const els = {
    githubBadge: document.getElementById("github-badge"),
    workspaceBadge: document.getElementById("workspace-badge"),
    modeGithubTab: document.getElementById("mode-github-tab"),
    modePathTab: document.getElementById("mode-path-tab"),
    modePasteTab: document.getElementById("mode-paste-tab"),
    githubGroup: document.getElementById("github-input-group"),
    pathGroup: document.getElementById("path-input-group"),
    pasteGroup: document.getElementById("paste-input-group"),
    inputRepoSearch: document.getElementById("input-repo-search"),
    inputGithubToken: document.getElementById("input-github-token"),
    btnFetchRepos: document.getElementById("btn-fetch-repos"),
    selectGithubRepo: document.getElementById("select-github-repo"),
    repoCount: document.getElementById("repo-count"),
    inputGithubRepo: document.getElementById("input-github-repo"),
    inputGithubRef: document.getElementById("input-github-ref"),
    scanForm: document.getElementById("scan-form"),
    inputPath: document.getElementById("input-path"),
    inputYaml: document.getElementById("input-yaml"),
    inputFailOn: document.getElementById("input-fail-on"),
    ignorePicker: document.getElementById("ignore-picker"),
    btnIgnoreToggle: document.getElementById("btn-ignore-toggle"),
    ignoreSummary: document.getElementById("ignore-summary"),
    ignoreMenu: document.getElementById("ignore-menu"),
    btnIgnoreClear: document.getElementById("btn-ignore-clear"),
    ignoreOptions: document.getElementById("ignore-options"),
    btnRunScan: document.getElementById("btn-run-scan"),
    btnLoadRules: document.getElementById("btn-load-rules"),
    btnCopyCmd: document.getElementById("btn-copy-cmd"),
    btnDownloadJson: document.getElementById("btn-download-json"),
    btnDownloadSarif: document.getElementById("btn-download-sarif"),
    executedCommand: document.getElementById("executed-command"),
    statusBadge: document.getElementById("status-badge"),
    noticeBanner: document.getElementById("notice-banner"),
    errorBanner: document.getElementById("error-banner"),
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

  function setStatus(label, kind) {
    els.statusBadge.textContent = label;
    els.statusBadge.className = "status-badge status-" + kind;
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

  function setMode(mode) {
    state.mode = mode;
    const isGithub = mode === "github";
    const isPath = mode === "path";
    const isPaste = mode === "paste";

    els.modeGithubTab.classList.toggle("active", isGithub);
    els.modePathTab.classList.toggle("active", isPath);
    els.modePasteTab.classList.toggle("active", isPaste);
    els.modeGithubTab.setAttribute("aria-selected", String(isGithub));
    els.modePathTab.setAttribute("aria-selected", String(isPath));
    els.modePasteTab.setAttribute("aria-selected", String(isPaste));

    els.githubGroup.classList.toggle("hidden", !isGithub);
    els.pathGroup.classList.toggle("hidden", !isPath);
    els.pasteGroup.classList.toggle("hidden", !isPaste);

    els.btnRunScan.textContent = isGithub ? "Secili Repoyu Tara" : "Taramayi Baslat";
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
    if (viewName === "rules" && !state.rulesLoaded) {
      loadRules(true);
    }
  }

  function setControlsDisabled(disabled) {
    els.btnRunScan.disabled = disabled;
    els.btnFetchRepos.disabled = disabled;
    document.querySelectorAll("[data-preset]").forEach((btn) => {
      btn.disabled = disabled;
    });
    els.btnLoadRules.disabled = disabled;
  }

  function createTextEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    el.textContent = text;
    return el;
  }

  function updateIgnoreSummary() {
    const count = state.ignoredRules.size;
    if (count === 0) {
      els.ignoreSummary.textContent = "Tum kurallar aktif (secim yok)";
    } else if (count === 1) {
      const [only] = Array.from(state.ignoredRules);
      els.ignoreSummary.textContent = "1 kural haric: " + only;
    } else {
      els.ignoreSummary.textContent = count + " kural haric tutuldu";
    }
  }

  function setIgnoreMenuOpen(open) {
    els.ignoreMenu.classList.toggle("hidden", !open);
    els.btnIgnoreToggle.setAttribute("aria-expanded", String(open));
  }

  function renderIgnoreOptions(rules) {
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
        updateIgnoreSummary();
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
    updateIgnoreSummary();
  }

  function renderRepoList() {
    const query = els.inputRepoSearch.value.trim().toLowerCase();
    const filtered = query
      ? state.repos.filter(
          (r) =>
            r.full_name.toLowerCase().includes(query) ||
            (r.description && r.description.toLowerCase().includes(query)),
        )
      : state.repos;

    els.selectGithubRepo.textContent = "";
    els.repoCount.textContent = String(filtered.length);

    if (filtered.length === 0) {
      const opt = document.createElement("option");
      opt.disabled = true;
      opt.textContent = state.repos.length === 0
        ? "Repo bulunamadi veya GitHub baglantisi yok"
        : "Aramaya uyan repo yok";
      els.selectGithubRepo.appendChild(opt);
      return;
    }

    const currentSelected = els.inputGithubRepo.value.trim();
    for (const repo of filtered) {
      const opt = document.createElement("option");
      opt.value = repo.full_name;
      const vis = repo.private ? "private" : "public";
      opt.textContent = repo.full_name + "  [" + vis + " | " + repo.default_branch + "]";
      if (repo.full_name === currentSelected) {
        opt.selected = true;
      }
      els.selectGithubRepo.appendChild(opt);
    }
  }

  async function refreshGithubStatusAndRepos() {
    showError("");
    els.githubBadge.textContent = "GitHub: baglaniyor...";
    try {
      const statusResp = await fetch("/api/github/status", { headers: authHeaders() });
      const statusData = await statusResp.json();
      if (!statusResp.ok || !statusData.connected) {
        els.githubBadge.textContent = "GitHub: bagli degil";
        if (statusData.error) {
          showError(statusData.error);
        }
        return;
      }

      els.githubBadge.textContent = "GitHub: " + statusData.user + " (" + statusData.source + ")";

      const reposResp = await fetch("/api/github/repos", { headers: authHeaders() });
      const reposData = await reposResp.json();
      if (!reposResp.ok) {
        showError(reposData.error || "Repolar cekilemedi.");
        return;
      }

      state.repos = reposData.repos || [];
      if (!els.inputGithubRepo.value.trim() && state.repos.length > 0) {
        els.inputGithubRepo.value = state.repos[0].full_name;
      }
      renderRepoList();
    } catch (err) {
      els.githubBadge.textContent = "GitHub: baglanti hatasi";
      showError("GitHub durumu alinamadi: " + err.message);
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
      els.findingsEmpty.textContent =
        "Yukaridan bir GitHub reposu secin veya hizli tarama butonlarindan birini calistirin.";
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

  async function runScan(overridePath) {
    setIgnoreMenuOpen(false);
    const payload = {
      fail_on: els.inputFailOn.value,
      ignore: Array.from(state.ignoredRules).sort().join(","),
    };

    if (typeof overridePath === "string") {
      setMode("path");
      els.inputPath.value = overridePath;
      payload.path = overridePath;
    } else if (state.mode === "github") {
      const repoName = els.inputGithubRepo.value.trim();
      if (!repoName) {
        showError("Lutfen listeden bir GitHub reposu secin veya owner/repo girin.");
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
        return;
      }
      payload.yaml_content = yamlText;
    } else {
      payload.path = els.inputPath.value.trim() || ".";
    }

    showNotice("");
    showError("");
    setControlsDisabled(true);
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
      setControlsDisabled(false);
    }
  }

  async function loadRules(interactive) {
    if (interactive) {
      setControlsDisabled(true);
      setStatus("Kurallar Yukleniyor...", "running");
    }
    try {
      const resp = await fetch("/api/rules");
      const data = await resp.json();
      const rules = data.rules || [];
      renderIgnoreOptions(rules);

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

      if (interactive) {
        els.executedCommand.textContent = data.command || "wfguard rules";
        if (data.terminal_output) {
          els.terminalPre.textContent = data.terminal_output;
        }
        setStatus("Hazir (Exit " + data.exit_code + ")", "ok");
      }
      state.rulesLoaded = true;
    } catch (err) {
      if (interactive) {
        setStatus("Hata", "err");
        showError("Kurallar yuklenemedi: " + err.message);
      }
    } finally {
      if (interactive) {
        setControlsDisabled(false);
      }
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

  els.modeGithubTab.addEventListener("click", () => setMode("github"));
  els.modePathTab.addEventListener("click", () => setMode("path"));
  els.modePasteTab.addEventListener("click", () => setMode("paste"));

  els.btnIgnoreToggle.addEventListener("click", () => {
    const willOpen = els.ignoreMenu.classList.contains("hidden");
    setIgnoreMenuOpen(willOpen);
  });

  els.btnIgnoreClear.addEventListener("click", () => {
    state.ignoredRules.clear();
    els.ignoreOptions.querySelectorAll("input[type='checkbox']").forEach((cb) => {
      cb.checked = false;
    });
    updateIgnoreSummary();
  });

  document.addEventListener("click", (event) => {
    if (!els.ignorePicker.contains(event.target)) {
      setIgnoreMenuOpen(false);
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      setIgnoreMenuOpen(false);
    }
  });

  els.inputRepoSearch.addEventListener("input", renderRepoList);

  els.selectGithubRepo.addEventListener("change", () => {
    if (els.selectGithubRepo.value) {
      els.inputGithubRepo.value = els.selectGithubRepo.value;
    }
  });

  els.selectGithubRepo.addEventListener("dblclick", () => {
    if (els.selectGithubRepo.value) {
      els.inputGithubRepo.value = els.selectGithubRepo.value;
      setView("findings");
      runScan();
    }
  });

  els.btnFetchRepos.addEventListener("click", () => {
    refreshGithubStatusAndRepos();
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

  document.querySelectorAll("[data-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setView("findings");
      runScan(btn.dataset.preset);
    });
  });

  els.btnLoadRules.addEventListener("click", () => {
    setView("rules");
    loadRules(true);
  });

  els.scanForm.addEventListener("submit", (event) => {
    event.preventDefault();
    setView("findings");
    runScan();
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
  loadRules(false);
  refreshGithubStatusAndRepos();
})();
