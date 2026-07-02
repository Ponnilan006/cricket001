// ==========================================
// CricCode Scoreboard - Application Logic
// ==========================================

// --- State Variables ---
let battingTeam = "Chennai Kings";
let bowlingTeam = "Mumbai Titans";
let target = null;
let maxOvers = 5;

let runs = 0;
let wickets = 0;
let balls = 0;
let overs = 0.0;

// Player rosters
let batsmen = [];
let bowler = {
  name: "J. Bumrah",
  ballsBowled: 0,
  runsConceded: 0,
  wickets: 0,
  maidens: 0
};

// Index tracking
let strikerIndex = 0;
let nonStrikerIndex = 1;

// Over tracking
let overLog = [];
let currentOverRunsTracker = 0; // Tracks runs in current over for maiden calculation

// History for Undo function
let matchHistory = [];

// Track active function for visualization
let activeFunctionTimeout = null;

// --- Initialize / Setup ---

function startMatch(event) {
  event.preventDefault();
  
  // Extract values from form
  battingTeam = document.getElementById("batting-team").value || "Batters";
  bowlingTeam = document.getElementById("bowling-team").value || "Bowlers";
  const startBatsman1 = document.getElementById("batsman-1").value || "Striker";
  const startBatsman2 = document.getElementById("batsman-2").value || "Non-Striker";
  const bowlerName = document.getElementById("bowler-name").value || "Bowler";
  maxOvers = parseInt(document.getElementById("match-overs").value) || 5;
  
  const targetVal = document.getElementById("target-score").value;
  target = targetVal ? parseInt(targetVal) : null;

  // Initialize batsmen list
  batsmen = [
    { name: startBatsman1, runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false },
    { name: startBatsman2, runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false }
  ];
  
  strikerIndex = 0;
  nonStrikerIndex = 1;

  // Initialize bowler
  bowler = {
    name: bowlerName,
    ballsBowled: 0,
    runsConceded: 0,
    wickets: 0,
    maidens: 0
  };

  // Reset variables
  runs = 0;
  wickets = 0;
  balls = 0;
  overs = 0.0;
  overLog = [];
  currentOverRunsTracker = 0;
  matchHistory = [];

  // Hide modal and show app
  document.getElementById("setup-modal").classList.add("hidden");
  document.getElementById("app-container").classList.remove("hidden");

  // Show target UI elements if chasing
  const targetBadge = document.getElementById("display-target");
  const displayChaseStatus = document.getElementById("display-chase-status");
  const targetRrContainer = document.getElementById("target-rr-container");

  if (target !== null) {
    targetBadge.innerText = `Target: ${target}`;
    targetBadge.classList.remove("hidden");
    displayChaseStatus.classList.remove("hidden");
    targetRrContainer.classList.remove("hidden");
  } else {
    targetBadge.classList.add("hidden");
    displayChaseStatus.classList.add("hidden");
    targetRrContainer.classList.add("hidden");
  }

  // Clear logs
  clearConsoleLog();
  logConsole(`Match Initialized: ${battingTeam} vs ${bowlingTeam}`, "system-msg");
  logConsole(`Target: ${target !== null ? target : "N/A"} | Overs: ${maxOvers}`, "system-msg");
  logConsole(`Striker: ${batsmen[strikerIndex].name} | Non-Striker: ${batsmen[nonStrikerIndex].name}`, "system-msg");
  logConsole(`Bowler: ${bowler.name}`, "system-msg");

  updateDOM();
}

// --- Undo snapshot ---
function saveStateSnapshot() {
  const snapshot = {
    runs,
    wickets,
    balls,
    overs,
    strikerIndex,
    nonStrikerIndex,
    batsmen: JSON.parse(JSON.stringify(batsmen)),
    bowler: { ...bowler },
    overLog: [...overLog],
    currentOverRunsTracker
  };
  matchHistory.push(snapshot);
  
  // Enable undo button
  document.getElementById("undo-btn").disabled = false;
}

function undoLastEvent() {
  if (matchHistory.length === 0) return;
  
  const previousState = matchHistory.pop();
  
  runs = previousState.runs;
  wickets = previousState.wickets;
  balls = previousState.balls;
  overs = previousState.overs;
  strikerIndex = previousState.strikerIndex;
  nonStrikerIndex = previousState.nonStrikerIndex;
  batsmen = previousState.batsmen;
  bowler = previousState.bowler;
  overLog = previousState.overLog;
  currentOverRunsTracker = previousState.currentOverRunsTracker;
  
  if (matchHistory.length === 0) {
    document.getElementById("undo-btn").disabled = true;
  }
  
  logConsole("↩️ Last ball action undone.", "error-msg");
  updateDOM();
  highlightActiveFunction("undoLastEvent");
}

// --- Ball Events ---

function handleBallEvent(runsAmount) {
  saveStateSnapshot();
  highlightActiveFunction("addRuns");

  // Local variables mapping to concept
  const strikerName = batsmen[strikerIndex].name;

  // 1. Update team score
  runs += runsAmount;
  currentOverRunsTracker += runsAmount;

  // 2. Update active striker stats
  batsmen[strikerIndex].runs += runsAmount;
  batsmen[strikerIndex].balls += 1;
  if (runsAmount === 4) batsmen[strikerIndex].fours++;
  if (runsAmount === 6) batsmen[strikerIndex].sixes++;

  // 3. Update bowler stats & legal balls
  balls++;
  bowler.ballsBowled++;
  bowler.runsConceded += runsAmount;

  // Track over log
  let ballSymbol = runsAmount === 0 ? "●" : runsAmount.toString();
  overLog.push(ballSymbol);

  // Console output
  logConsole(`Ball ${getOverString(balls)}: ${strikerName} scores ${runsAmount} run(s) off ${bowler.name}.`, "action-msg");

  // 4. Check boundaries & celebrate
  if (runsAmount === 4 || runsAmount === 6) {
    triggerBoundaryCelebration(runsAmount);
    logConsole(`🔥 Boundary! ${runsAmount} runs.`, "update-msg");
  }

  // Check if over completed before rotation
  const isOverComplete = balls % 6 === 0;

  // 5. Rotate strike on odd runs
  if (runsAmount % 2 !== 0) {
    rotateStrike();
  }

  // 6. Calculate overs
  overs = Math.floor(balls / 6) + (balls % 6) / 10;

  // 7. Check if over is completed
  if (isOverComplete) {
    handleOverCompletion();
  }

  // 8. Check match end condition
  checkMatchStatus();

  updateDOM();
}

function handleExtraEvent(extraType) {
  saveStateSnapshot();
  highlightActiveFunction("addRuns");

  // Extras do not count as legal balls
  runs += 1;
  currentOverRunsTracker += 1;
  bowler.runsConceded += 1;

  if (extraType === "WD") {
    overLog.push("wd");
    logConsole(`Ball ${getOverString(balls + 1)} (WD): Wide ball. +1 run to ${battingTeam}.`, "action-msg");
  } else if (extraType === "NB") {
    overLog.push("nb");
    logConsole(`Ball ${getOverString(balls + 1)} (NB): No Ball. +1 run to ${battingTeam}.`, "action-msg");
  }

  checkMatchStatus();
  updateDOM();
}

function handleWicketEvent() {
  saveStateSnapshot();
  highlightActiveFunction("recordWicket");

  const outBatsman = batsmen[strikerIndex].name;
  
  // Wicket counts as a legal ball
  wickets++;
  bowler.wickets++;
  batsmen[strikerIndex].balls++;
  batsmen[strikerIndex].isOut = true;
  
  balls++;
  bowler.ballsBowled++;
  
  overLog.push("W");
  logConsole(`WICKET! ${outBatsman} is OUT. Bowler: ${bowler.name}.`, "error-msg");

  overs = Math.floor(balls / 6) + (balls % 6) / 10;

  const isOverComplete = balls % 6 === 0;

  // If match is over or all out, end immediately
  if (wickets >= 10 || checkMatchEndConditions()) {
    updateDOM();
    if (isOverComplete) {
      handleOverCompletion();
    }
    checkMatchStatus();
  } else {
    // Open new batsman modal
    document.getElementById("out-batsman-display").innerText = `${outBatsman} has been dismissed.`;
    document.getElementById("new-batsman-name").value = "";
    document.getElementById("wicket-modal").classList.remove("hidden");
    
    if (isOverComplete) {
      // We will rotate strike after the new batsman is added to avoid bugs
      this.shouldRotateAfterNewBatsman = true;
    } else {
      this.shouldRotateAfterNewBatsman = false;
    }
  }
}

function submitNewBatsman(event) {
  event.preventDefault();
  const nextName = document.getElementById("new-batsman-name").value || `Batsman ${batsmen.length + 1}`;

  // Add next batsman to state
  batsmen.push({
    name: nextName,
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
    isOut: false
  });

  // New batsman takes strike
  strikerIndex = batsmen.length - 1;

  document.getElementById("wicket-modal").classList.add("hidden");
  logConsole(`🏏 ${nextName} walks out to the crease and takes strike.`, "system-msg");

  // Check if strike needs to rotate due to over ending on the wicket
  if (this.shouldRotateAfterNewBatsman) {
    handleOverCompletion();
  }

  updateDOM();
}

function handleRotateStrike() {
  highlightActiveFunction("rotateStrike");
  rotateStrike();
  logConsole(`Strike manual rotation. Striker: ${batsmen[strikerIndex].name}.`, "system-msg");
  updateDOM();
}

// --- Helper Functions ---

function rotateStrike() {
  const temp = strikerIndex;
  strikerIndex = nonStrikerIndex;
  nonStrikerIndex = temp;
}

function handleOverCompletion() {
  logConsole(`🛑 Over complete! End of Over ${Math.floor(balls / 6)}.`, "system-msg");
  
  // Check if maiden over (0 runs conceded in 6 balls, or rather no runs off bat/wides/no-balls in this over)
  if (currentOverRunsTracker === 0) {
    bowler.maidens++;
    logConsole(`🌟 Maiden over bowled by ${bowler.name}!`, "update-msg");
  }
  currentOverRunsTracker = 0; // Reset over runs

  // Clear over log
  overLog = [];

  // Rotate strike at the end of the over (unless match is over)
  if (!checkMatchEndConditions()) {
    rotateStrike();
    logConsole(`🔄 Over end: Strike rotated. Striker is now ${batsmen[strikerIndex].name}.`, "system-msg");
  }
}

function getOverString(totalBalls) {
  const completedOvers = Math.floor(totalBalls / 6);
  const remainingBalls = totalBalls % 6 === 0 ? 6 : totalBalls % 6;
  return `${completedOvers}.${remainingBalls}`;
}

function checkMatchEndConditions() {
  // Chasing target reached
  if (target !== null && runs >= target) {
    return true;
  }
  // All out
  if (wickets >= 10) {
    return true;
  }
  // Overs completed
  if (balls >= maxOvers * 6) {
    return true;
  }
  return false;
}

function checkMatchStatus() {
  if (checkMatchEndConditions()) {
    let resultMessage = "";
    if (target !== null) {
      if (runs >= target) {
        resultMessage = `${battingTeam} won by ${10 - wickets} wickets! 🎉`;
      } else if (wickets >= 10 || balls >= maxOvers * 6) {
        const diff = target - 1 - runs;
        resultMessage = `${bowlingTeam} won by ${diff} runs! 🏆`;
      }
    } else {
      if (wickets >= 10) {
        resultMessage = `Innings complete! All Out for ${runs}. Target for ${bowlingTeam} is ${runs + 1}.`;
      } else if (balls >= maxOvers * 6) {
        resultMessage = `Innings complete! ${battingTeam} scored ${runs}/${wickets}. Target for ${bowlingTeam} is ${runs + 1}.`;
      }
    }
    
    logConsole(`🏁 Match Finished! ${resultMessage}`, "update-msg");
    showSummaryModal(resultMessage);
  }
}

// --- UI Updates & Rendering ---

function updateDOM() {
  // 1. Banner stats
  document.getElementById("display-runs").innerText = runs;
  document.getElementById("display-wickets").innerText = wickets;
  
  // Format overs properly
  const formattedOvers = (Math.floor(balls / 6) + (balls % 6) / 10).toFixed(1);
  document.getElementById("display-overs").innerText = formattedOvers;
  document.getElementById("display-max-overs").innerText = `/ ${maxOvers}`;

  // 2. Calculations
  const crr = getRunRate(runs, balls);
  document.getElementById("display-crr").innerText = crr;

  if (target !== null) {
    const ballsRemaining = (maxOvers * 6) - balls;
    const runsNeeded = target - runs;
    const displayChase = document.getElementById("display-chase-status");
    
    if (runsNeeded > 0 && ballsRemaining > 0) {
      const rrr = getRunRate(runsNeeded, ballsRemaining);
      document.getElementById("display-rrr").innerText = rrr;
      displayChase.innerText = `Need ${runsNeeded} runs off ${ballsRemaining} balls (CRR: ${crr} | RRR: ${rrr})`;
    } else if (runsNeeded <= 0) {
      displayChase.innerText = `Target Chased Successfully!`;
      document.getElementById("display-rrr").innerText = "0.00";
    } else {
      displayChase.innerText = `Match Ended. Chased failed by ${runsNeeded} runs.`;
      document.getElementById("display-rrr").innerText = "N/A";
    }
  }

  // 3. Render Batsmen Table
  const batsmenTbody = document.getElementById("batsmen-tbody");
  batsmenTbody.innerHTML = "";
  
  batsmen.forEach((p, idx) => {
    // Only display active batsmen, or batsman who are out.
    // If a batsman hasn't faced a ball and isn't on strike, they might be in queue.
    // In our simplified app, we display active batsmen + those who are already out.
    const isActive = (idx === strikerIndex || idx === nonStrikerIndex) && !p.isOut;
    const isStriker = idx === strikerIndex && !p.isOut;
    
    // We only display players that have played (active or out)
    if (isActive || p.isOut) {
      const tr = document.createElement("tr");
      if (p.isOut) tr.style.opacity = "0.5";
      
      const sr = getStrikeRate(p.runs, p.balls);

      tr.innerHTML = `
        <td class="player-name-cell">
          ${isStriker ? '<span class="strike-dot"></span>' : ''}
          <span style="${isStriker ? 'color: var(--primary); font-weight: 700;' : ''}">${p.name} ${p.isOut ? '(out)' : ''}</span>
        </td>
        <td class="text-right font-semibold">${p.runs}</td>
        <td class="text-right">${p.balls}</td>
        <td class="text-right">${p.fours}</td>
        <td class="text-right">${p.sixes}</td>
        <td class="text-right font-mono">${sr}</td>
      `;
      batsmenTbody.appendChild(tr);
    }
  });

  // 4. Render Bowler Table
  const bowlerTbody = document.getElementById("bowler-tbody");
  const bowlerOvers = (Math.floor(bowler.ballsBowled / 6) + (bowler.ballsBowled % 6) / 10).toFixed(1);
  const economy = getEconomy(bowler.runsConceded, bowler.ballsBowled);
  
  bowlerTbody.innerHTML = `
    <tr>
      <td class="font-semibold">${bowler.name}</td>
      <td class="text-right">${bowlerOvers}</td>
      <td class="text-right">${bowler.maidens}</td>
      <td class="text-right">${bowler.runsConceded}</td>
      <td class="text-right font-semibold" style="color: var(--danger);">${bowler.wickets}</td>
      <td class="text-right font-mono">${economy}</td>
    </tr>
  `;

  // 5. Over History Bubbles
  const historyContainer = document.getElementById("balls-history");
  if (overLog.length === 0) {
    historyContainer.innerHTML = `<span class="empty-over-text">Waiting for first ball...</span>`;
  } else {
    historyContainer.innerHTML = "";
    overLog.forEach(b => {
      const bubble = document.createElement("span");
      bubble.classList.add("ball-bubble");
      bubble.innerText = b;

      if (b === "●" || b === "0") {
        bubble.classList.add("dot-ball");
      } else if (b === "4") {
        bubble.classList.add("boundary-four");
      } else if (b === "6") {
        bubble.classList.add("boundary-six");
      } else if (b === "W") {
        bubble.classList.add("wicket-ball");
      } else if (b === "wd" || b === "nb") {
        bubble.classList.add("extra-ball");
      }
      historyContainer.appendChild(bubble);
    });
  }

  // 6. Update Live Variables Panel
  updateVariablesPanel();
}

// --- Live JS Variables Panel Update ---

function updateVariablesPanel() {
  updateVariableDOM("val-runs", runs);
  updateVariableDOM("val-wickets", wickets);
  updateVariableDOM("val-balls", balls);
  
  const formattedOvers = (Math.floor(balls / 6) + (balls % 6) / 10).toFixed(1);
  updateVariableDOM("val-overs", formattedOvers);

  if (batsmen[strikerIndex]) {
    updateVariableDOM("val-striker-name", `"${batsmen[strikerIndex].name}"`);
    updateVariableDOM("val-striker-runs", batsmen[strikerIndex].runs);
    updateVariableDOM("val-striker-balls", batsmen[strikerIndex].balls);
    updateVariableDOM("val-striker-fours", batsmen[strikerIndex].fours);
    updateVariableDOM("val-striker-sixes", batsmen[strikerIndex].sixes);
  }

  if (bowler) {
    updateVariableDOM("val-bowler-name", `"${bowler.name}"`);
    updateVariableDOM("val-bowler-balls", bowler.ballsBowled);
    updateVariableDOM("val-bowler-runs", bowler.runsConceded);
    updateVariableDOM("val-bowler-wickets", bowler.wickets);
  }
}

function updateVariableDOM(elementId, value) {
  const el = document.getElementById(elementId);
  if (el) {
    const prevText = el.innerText;
    const newText = value.toString();
    
    if (prevText !== newText) {
      el.innerText = newText;
      el.classList.remove("code-val-flash");
      void el.offsetWidth; // Trigger reflow for animation restart
      el.classList.add("code-val-flash");
    }
  }
}

// --- Formula helpers ---

function getStrikeRate(runsVal, ballsVal) {
  if (ballsVal === 0) return "0.00";
  return ((runsVal / ballsVal) * 100).toFixed(2);
}

function getRunRate(runsVal, totalBallsVal) {
  if (totalBallsVal === 0) return "0.00";
  const oversVal = totalBallsVal / 6;
  return (runsVal / oversVal).toFixed(2);
}

function getEconomy(runsConcededVal, ballsBowledVal) {
  if (ballsBowledVal === 0) return "0.00";
  const oversVal = ballsBowledVal / 6;
  return (runsConcededVal / oversVal).toFixed(2);
}

// --- Interactive Console ---

function logConsole(message, type) {
  const consoleContainer = document.getElementById("console-logs");
  const line = document.createElement("div");
  line.classList.add("console-line", type);
  
  const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  line.innerHTML = `[${time}] > ${message}`;
  
  consoleContainer.appendChild(line);
  consoleContainer.scrollTop = consoleContainer.scrollHeight;
}

function clearConsoleLog() {
  document.getElementById("console-logs").innerHTML = `
    <div class="console-line system-msg">> Console cleared. Engine ready.</div>
  `;
}

// --- Boundary Celebration ---

function triggerBoundaryCelebration(type) {
  const overlay = document.getElementById("celebration-overlay");
  const text = document.getElementById("celebration-text");
  
  overlay.className = "celebration-overlay"; // reset classes
  if (type === 6) {
    overlay.classList.add("six-hit");
    text.innerText = "6! SIX";
  } else {
    text.innerText = "4! FOUR";
  }
  
  overlay.classList.remove("hidden");
  
  setTimeout(() => {
    overlay.classList.add("hidden");
  }, 1000);
}

// --- Function Code Panel Inspector ---

function showFunctionCode(fnName) {
  // Hide all code blocks
  document.querySelectorAll(".fn-code-block").forEach(el => el.classList.add("hidden"));
  // Deactivate all tabs
  document.querySelectorAll(".tab-btn").forEach(el => el.classList.remove("active"));
  
  // Show selected block and activate tab
  document.getElementById(`code-${fnName}`).classList.remove("hidden");
  document.getElementById(`tab-${fnName}`).classList.add("active");
}

function highlightActiveFunction(fnName) {
  const indicator = document.getElementById("active-fn-indicator");
  indicator.innerText = `${fnName}()`;
  indicator.classList.add("active-mode");
  
  // Swap tabs automatically to show running code
  if (fnName === "addRuns" || fnName === "recordWicket") {
    showFunctionCode(fnName);
  } else if (fnName === "rotateStrike" || fnName === "undoLastEvent") {
    // These are quick actions, let's keep addRuns open
    showFunctionCode("addRuns");
  }

  if (activeFunctionTimeout) clearTimeout(activeFunctionTimeout);
  
  activeFunctionTimeout = setTimeout(() => {
    indicator.innerText = "Ready";
    indicator.classList.remove("active-mode");
  }, 1500);
}

// --- Summary & Reset Options ---

function showSummaryModal(resultText) {
  document.getElementById("summary-title").innerText = resultText;
  
  const scoreBanner = `${battingTeam}: ${runs}/${wickets} (${(Math.floor(balls / 6) + (balls % 6) / 10).toFixed(1)} overs)`;
  document.getElementById("summary-team-score").innerText = scoreBanner;
  
  // Populate batsmen table in summary
  const summaryBatsmenTbody = document.getElementById("summary-batsmen-tbody");
  summaryBatsmenTbody.innerHTML = "";
  
  batsmen.forEach(p => {
    const sr = getStrikeRate(p.runs, p.balls);
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><strong>${p.name}</strong> ${p.isOut ? '(out)' : '(not out)'}</td>
      <td class="text-right">${p.runs}</td>
      <td class="text-right">${p.balls}</td>
      <td class="text-right">${p.fours}</td>
      <td class="text-right">${p.sixes}</td>
      <td class="text-right font-mono">${sr}</td>
    `;
    summaryBatsmenTbody.appendChild(tr);
  });

  document.getElementById("summary-modal").classList.remove("hidden");
}

function restartWithSameSettings() {
  document.getElementById("summary-modal").classList.add("hidden");
  
  // Reinitialize setup form elements and submit manually
  const event = { preventDefault: () => {} };
  startMatch(event);
}

function resetMatch() {
  document.getElementById("summary-modal").classList.add("hidden");
  document.getElementById("app-container").classList.add("hidden");
  document.getElementById("setup-modal").classList.remove("hidden");
}
