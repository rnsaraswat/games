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
    rule.innerHTML = `                <h3>1. Objective</h3>
                <p>Diye gaye sabhi 7 geometric pieces (tans) ko target outline (silhouette) ke andar bilkul fit karein.
                </p>

                <h3>2. Basic Rules</h3>
                <ul>
                    <li><strong>Use All 7 Pieces:</strong> Level complete karne ke liye sabhi 7 pieces (2 bade
                        triangles, 1 medium triangle, 2 chhote triangles, 1 square, aur 1 parallelogram) use karna
                        zaroori hai.</li>
                    <li><strong>No Overlapping:</strong> Koi bhi do pieces ek-doosre ke upar overlap nahi hone chahiye.
                        Agar koi piece overlap karega toh uska border red dikhega aur level pass nahi hoga.</li>
                    <li><strong>Stay Inside Outline:</strong> Sabhi pieces target shape ke boundary ke andar hi rehne
                        chahiye.</li>
                </ul>

                <h3>3. Controls</h3>
                <ul>
                    <li><strong>Move (Drag):</strong> Kisi bhi piece ko click ya touch karke drag karein.</li>
                    <li><strong>Rotate (-45° / +45°):</strong> Piece select karke niche toolbar ke rotate buttons se
                        ghumayein.</li>
                    <li><strong>Flip Piece:</strong> Parallelogram (ya kisi bhi piece) ko mirror-flip karne ke liye Flip
                        button dabayein.</li>
                    <li><strong>Auto-Snap:</strong> Jab aap piece ko target corner ya doosre piece ke paas chhodenge,
                        toh woh apne aap snap ho jayega.</li>
                    <li><strong>Hint:</strong> Agar kisi level mein atak jaayein toh Hint button se solution outlines
                        dekh sakte hain.</li>
                </ul>

                <h3>4. Level Progress</h3>
                <ul>
                    <li><strong>Green:</strong> Pass ho chuke levels (dubara khel sakte hain).</li>
                    <li><strong>Orange:</strong> Current unlocked level jo abhi khelna hai.</li>
                    <li><strong>Gray (Locked):</strong> Agle levels jo pichhla level pass karne par unlock honge.</li>
                </ul>`;
    document.getElementById("rulesPopup").style.display = "block";
}

export function hideRules() {
    document.getElementById("rulesPopup").style.display = "none";
    document.getElementById("toggle-rules").textContent = "📜View Rules";
}