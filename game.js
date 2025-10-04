// 1. Setup
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score');
const levelEl = document.getElementById('level');
const livesEl = document.getElementById('lives');
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
let backgroundMusicStarted = false;

function playBackgroundMusic() {
    if (backgroundMusicStarted || audioCtx.state !== 'running') return;

    backgroundMusicStarted = true;

    const musicOscillator = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();

    musicOscillator.type = 'sine';
    musicOscillator.frequency.setValueAtTime(120, audioCtx.currentTime);

    gainNode.gain.setValueAtTime(0.3, audioCtx.currentTime);

    musicOscillator.connect(gainNode);
    gainNode.connect(audioCtx.destination);

    musicOscillator.start();
}

canvas.width = 600;
canvas.height = 700;

let score = 0;
let level = 1;
let lives = 3;
let gameOver = false;

// Starfield
const stars = [];
function drawStars() {
    ctx.save();
    ctx.fillStyle = 'white';
    stars.forEach(star => {
        ctx.beginPath();
        ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
        ctx.globalAlpha = star.opacity;
        ctx.fill();
    });
    ctx.restore();
}

function moveStars() {
    stars.forEach(star => {
        star.y += star.speed;
        if (star.y > canvas.height) {
            star.y = 0;
            star.x = Math.random() * canvas.width;
        }
    });
}

// 2. Player
const player = {
    x: canvas.width / 2 - 25,
    y: canvas.height - 60,
    width: 50,
    height: 30,
    speed: 5,
    dx: 0,
    invincible: false
};

function drawPlayer() {
    if (player.invincible && Math.floor(Date.now() / 150) % 2 === 0) {
        // Blinking effect when invincible
        return;
    }
    ctx.font = '40px sans-serif'; // Adjust size to fit player box
    ctx.textAlign = 'center';
    // Adjust y-position to align emoji within the collision box
    ctx.fillText('🛸', player.x + player.width / 2, player.y + player.height - 2);
}

function movePlayer() {
    player.x += player.dx;
    if (player.x < 0) player.x = 0;
    if (player.x + player.width > canvas.width) player.x = canvas.width - player.width;
}

// 3. Bullets
const bullets = [];
const enemyBullets = [];
const enemyBulletSpeed = 7;
let canShoot = true;

function playSound(type) {
    if (!audioCtx) return;
    const gainNode = audioCtx.createGain();
    gainNode.connect(audioCtx.destination);

    if (type === 'playerExplosion') {
        const bufferSize = audioCtx.sampleRate * 0.4; // 0.4 seconds of noise
        const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
        const output = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            output[i] = Math.random() * 2 - 1;
        }
        const noiseNode = audioCtx.createBufferSource();
        noiseNode.buffer = buffer;
        noiseNode.connect(gainNode);
        gainNode.gain.setValueAtTime(0.5, audioCtx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.4);
        noiseNode.start(audioCtx.currentTime);
        noiseNode.stop(audioCtx.currentTime + 0.4);
        return;
    }

    const oscillator = audioCtx.createOscillator();
    oscillator.connect(gainNode);

    switch (type) {
        case 'shoot':
            oscillator.type = 'square';
            oscillator.frequency.setValueAtTime(440, audioCtx.currentTime);
            oscillator.frequency.exponentialRampToValueAtTime(100, audioCtx.currentTime + 0.1);
            gainNode.gain.setValueAtTime(0.2, audioCtx.currentTime);
            gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.1);
            oscillator.start(audioCtx.currentTime);
            oscillator.stop(audioCtx.currentTime + 0.1);
            break;
        case 'explosion':
            oscillator.type = 'sawtooth';
            oscillator.frequency.setValueAtTime(160, audioCtx.currentTime);
            oscillator.frequency.exponentialRampToValueAtTime(20, audioCtx.currentTime + 0.2);
            gainNode.gain.setValueAtTime(0.3, audioCtx.currentTime);
            gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.2);
            oscillator.start(audioCtx.currentTime);
            oscillator.stop(audioCtx.currentTime + 0.2);
            break;
    }
}

function shoot() {
    if (!canShoot || gameOver) return;
    const speed = 10 + level; // Leveled bullet speed
    bullets.push({ x: player.x + player.width / 2 - 2.5, y: player.y, width: 5, height: 10, speed: speed });
    canShoot = false;
    setTimeout(() => { canShoot = true; }, 300);
    playSound('shoot');
}

function enemyShoot(enemy) {
    if (gameOver) return;
    enemyBullets.push({ x: enemy.x + enemy.width / 2 - 3, y: enemy.y + enemy.height, width: 6, height: 12, speed: enemyBulletSpeed });
}

function drawBullets() {
    ctx.fillStyle = '#ff0';
    bullets.forEach(b => ctx.fillRect(b.x, b.y, b.width, b.height));
}

function drawEnemyBullets() {
    ctx.fillStyle = '#ff6600'; // Orange enemy bullets
    enemyBullets.forEach(b => ctx.fillRect(b.x, b.y, b.width, b.height));
}

function moveBullets() {
    for (let i = bullets.length - 1; i >= 0; i--) {
        bullets[i].y -= bullets[i].speed;
        if (bullets[i].y < 0) bullets.splice(i, 1);
    }
}

function moveEnemyBullets() {
    for (let i = enemyBullets.length - 1; i >= 0; i--) {
        enemyBullets[i].y += enemyBullets[i].speed;
        if (enemyBullets[i].y > canvas.height) enemyBullets.splice(i, 1);
    }
}

// 4. Enemies
const enemies = [];
const enemyRows = 4, enemyCols = 8, enemyWidth = 40, enemyHeight = 30, enemyPadding = 15, enemyOffsetTop = 50, enemyOffsetLeft = 30;
let enemyDirection = 1;
const enemySpeed = 0.2, baseEnemyDropSpeed = 5, diveSpeed = 4;

function createEnemies() {
    enemies.length = 0;
    for (let c = 0; c < enemyCols; c++) {
        for (let r = 0; r < enemyRows; r++) {
            enemies.push({ x: c * (enemyWidth + enemyPadding) + enemyOffsetLeft, y: r * (enemyHeight + enemyPadding) + enemyOffsetTop, width: enemyWidth, height: enemyHeight, state: 'in_formation', diveSpeedY: 0 });
        }
    }
}

function triggerEnemyDive() {
    const formationEnemies = enemies.filter(e => e.state === 'in_formation');
    if (formationEnemies.length > 0) {
        const divingEnemy = formationEnemies[Math.floor(Math.random() * formationEnemies.length)];
        divingEnemy.state = 'diving';
        divingEnemy.diveSpeedY = diveSpeed + level * 0.5;
    }
}

function triggerEnemyShoot() {
    if (enemies.length > 0) {
        const shootingEnemy = enemies[Math.floor(Math.random() * enemies.length)];
        enemyShoot(shootingEnemy);
    }
}

function drawEnemies() {
    enemies.forEach(enemy => {
        const emoji = enemy.state === 'diving' ? '👽' : '👾';
        ctx.font = '30px sans-serif'; // Adjust size to fit enemy box
        ctx.textAlign = 'center';
        // Adjust y-position to align emoji within the collision box
        ctx.fillText(emoji, enemy.x + enemy.width / 2, enemy.y + enemy.height - 3);
    });
}

function moveEnemies() {
    let wallHit = false;
    for (let i = enemies.length - 1; i >= 0; i--) {
        const enemy = enemies[i];
        if (enemy.state === 'in_formation') {
            enemy.x += enemySpeed * enemyDirection;
            if (enemy.x + enemy.width > canvas.width || enemy.x < 0) wallHit = true;
            if (enemy.y + enemy.height > player.y) {
                handlePlayerHit();
            }
        } else if (enemy.state === 'diving') {
            enemy.y += enemy.diveSpeedY;
            if (enemy.y > canvas.height) {
                enemies.splice(i, 1);
                if (!player.invincible) {
                    handlePlayerHit();
                }
            }
        }
    }
    if (wallHit) {
        enemyDirection *= -1;
        enemies.forEach(e => { if (e.state === 'in_formation') e.y += baseEnemyDropSpeed + (level * 2); });
    }
}

// 5. Collision Detection
function detectCollisions() {
    // Bullet-Enemy collision
    for (let i = bullets.length - 1; i >= 0; i--) {
        for (let j = enemies.length - 1; j >= 0; j--) {
            const b = bullets[i], e = enemies[j];
            if (b && e && b.x < e.x + e.width && b.x + b.width > e.x && b.y < e.y + e.height && b.y + b.height > e.y) {
                playSound('explosion');
                enemies.splice(j, 1);
                bullets.splice(i, 1);
                score += 10;
                scoreEl.textContent = `Score: ${score}`;
            }
        }
    }
    // Player-Enemy Bullet collision
    for (let i = enemyBullets.length - 1; i >= 0; i--) {
        const b = enemyBullets[i];
        if (b && !player.invincible && b.x < player.x + player.width && b.x + b.width > player.x && b.y < player.y + player.height && b.y + b.height > player.y) {
            enemyBullets.splice(i, 1);
            handlePlayerHit();
        }
    }
    // Player-Enemy collision
    for (let j = enemies.length - 1; j >= 0; j--) {
        const e = enemies[j];
        if (!player.invincible && player.x < e.x + e.width && player.x + player.width > e.x && player.y < e.y + e.height && player.y + player.height > e.y) {
            handlePlayerHit();
        }
    }
}

function handlePlayerHit() {
    if (player.invincible) return;
    playSound('playerExplosion');
    lives--;
    livesEl.textContent = `Lives: ${lives}`;
    if (lives <= 0) {
        gameOver = true;
    } else {
        player.invincible = true;
        setTimeout(() => { player.invincible = false; }, 2000); // 2 seconds of invincibility
    }
}

function levelUp() {
    level++;
    levelEl.textContent = `Level: ${level}`;
    // Clear intervals and restart them with new difficulty
    clearInterval(diveInterval);
    clearInterval(shootInterval);
    diveInterval = setInterval(triggerEnemyDive, Math.max(500, 2000 - level * 100));
    shootInterval = setInterval(triggerEnemyShoot, Math.max(400, 1500 - level * 100));
    createEnemies();
}

// 6. Game Loop
function update() {
    if (gameOver) return;
    moveStars();
    movePlayer();
    moveBullets();
    moveEnemyBullets();
    moveEnemies();
    detectCollisions();
    if (enemies.length === 0 && !gameOver) {
        levelUp();
    }
}

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawStars();
    if (gameOver) {
        ctx.fillStyle = 'white';
        ctx.font = '50px Courier New';
        ctx.textAlign = 'center';
        ctx.fillText('GAME OVER', canvas.width / 2, canvas.height / 2 - 25);
        ctx.font = '20px Courier New';
        ctx.fillText(`Final Score: ${score}`, canvas.width / 2, canvas.height / 2 + 25);
        ctx.fillText("Press Enter to Restart", canvas.width / 2, canvas.height / 2 + 65);
        return;
    }
    drawPlayer();
    drawBullets();
    drawEnemyBullets();
    drawEnemies();
}

let diveInterval, shootInterval;

function createStars() {
    for (let i = 0; i < 150; i++) {
        stars.push({
            x: Math.random() * canvas.width,
            y: Math.random() * canvas.height,
            radius: Math.random() * 1.5,
            opacity: Math.random() * 0.75 + 0.25,
            speed: Math.random() * 0.5 + 0.2 // Add speed for parallax
        });
    }
}

function startGame() {
    createEnemies();
    createStars();
    diveInterval = setInterval(triggerEnemyDive, 2000);
    shootInterval = setInterval(triggerEnemyShoot, 1500);
    gameLoop();
}

function gameLoop() {
    update();
    draw();
    if (!gameOver) {
        requestAnimationFrame(gameLoop);
    }
}

// 7. Controls
function keyDown(e) {
    // Resume AudioContext on the first user interaction
    if (audioCtx.state === 'suspended') {
        audioCtx.resume().then(() => {
            playBackgroundMusic();
        });
    } else {
        playBackgroundMusic();
    }

    if (gameOver && e.key === 'Enter') {
        document.location.reload();
    }
    if (e.key === 'ArrowRight' || e.key === 'Right') player.dx = player.speed;
    else if (e.key === 'ArrowLeft' || e.key === 'Left') player.dx = -player.speed;
    else if (e.key === ' ' || e.key === 'Spacebar') shoot();
}

function keyUp(e) {
    if (e.key === 'ArrowRight' || e.key === 'Right' || e.key === 'ArrowLeft' || e.key === 'Left') player.dx = 0;
}

document.addEventListener('keydown', keyDown);
document.addEventListener('keyup', keyUp);

startGame();