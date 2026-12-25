document.getElementById("toggle-rules").addEventListener("click", () => {
    if (document.getElementById("rulesPopup").style.display == "none") {
        document.getElementById("rulesPopup").style.display == "flex";
        showRules();
    } else {
        // document.getElementById("rulesPopup").style.display == "flex";
        document.getElementById("rulesPopup").style.display = "none";
    }
});

document.getElementById("rulesCloseBtn").addEventListener("click", () => {
    document.getElementById("toggle-rules").textContent = "📜View Rules"
    document.getElementById("rulesPopup").style.display = "none";
});

function showRules() {
    let rule = document.getElementById("RulesBox");
    rule.style.textAlign = "left";
    rule.innerHTML = `                <div>
                    <h4>1. Objective</h4>
                    <p>Find the hidden 3-digit code using the clues.</p>
                </div>
                <div>
                    <h4>2. Digit Wheel</h4>
                    <p>Use the up and down arrows to set each of the three digits from 0 to 9.</p>
                </div>
                <div>
                    <h4>3. Read the Clues</h4>
                    <p>Each clue shows a trial code and tells you how many digits are correct and how many are in
                        the
                        correct position.</p>
                </div>
                <div>
                    <h4>4. Unlock</h4>
                    <p>Press UNLOCK to check your selected code. Each submitted code counts as one move.</p>
                </div>
                <div>
                    <h4>5. Levels</h4>
                    <p>Complete a level to unlock the next level. Previously completed levels remain available.</p>
                </div>
                <div>
                    <h4>6. Timer</h4>
                    <p>The timer runs while you play and stops when the game is paused.</p>
                </div>`;
    document.getElementById("rulesPopup").style.display = "block";
}

export function hideRules() {
    document.getElementById("rulesPopup").style.display = "none";
    document.getElementById("toggle-rules").textContent = "📜View Rules";
}