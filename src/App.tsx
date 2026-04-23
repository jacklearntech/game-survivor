/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Shield, 
  Heart, 
  Zap, 
  Skull, 
  ChevronRight, 
  RotateCcw, 
  Gamepad2, 
  Crosshair,
  Sword,
  Bomb
} from 'lucide-react';

// --- Types ---
type MechType = 'assault' | 'heavy' | 'blast';

interface MechConfig {
  hp: number;
  shield: number;
  speed: number;
  color: string;
  cooldowns: [number, number, number];
  name: string;
  ability: string;
}

const MECH_CONFIGS: Record<MechType, MechConfig> = {
  assault: { 
    name: '突击者-Z', 
    hp: 100, 
    shield: 50, 
    speed: 5, 
    color: '#06b6d4', 
    ability: '高速连射',
    cooldowns: [8, 20, 40] 
  },
  heavy: { 
    name: '泰坦-Mk2', 
    hp: 200, 
    shield: 100, 
    speed: 2.5, 
    color: '#3b82f6', 
    ability: '散射霰弹',
    cooldowns: [12, 15, 45] 
  },
  blast: { 
    name: '爆裂之魂', 
    hp: 150, 
    shield: 60, 
    speed: 3.5, 
    color: '#a855f7', 
    ability: '范围爆破',
    cooldowns: [10, 25, 35] 
  }
};

// --- Game Engine Classes ---

class Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;

  constructor(x: number, y: number, color: string, speed: number) {
    this.x = x;
    this.y = y;
    this.color = color;
    const angle = Math.random() * Math.PI * 2;
    const spd = Math.random() * speed;
    this.vx = Math.cos(angle) * spd;
    this.vy = Math.sin(angle) * spd;
    this.maxLife = 30 + Math.random() * 20;
    this.life = this.maxLife;
    this.size = 2 + Math.random() * 4;
  }

  update() {
    this.x += this.vx;
    this.y += this.vy;
    this.life--;
    this.size *= 0.95;
  }

  draw(ctx: CanvasRenderingContext2D) {
    ctx.globalAlpha = this.life / this.maxLife;
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

class Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  type: number;
  isEnemy: boolean;

  constructor(x: number, y: number, angle: number, type: number, isEnemy = false) {
    this.x = x;
    this.y = y;
    this.type = type;
    this.isEnemy = isEnemy;
    const speed = isEnemy ? 4 : 8;
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.life = 100;
    this.radius = type === 3 ? 15 : 4;
    this.damage = type === 1 ? 20 : type === 2 ? 15 : 50;
    
    if (type === 3 && !isEnemy) {
      this.vx *= 0.4;
      this.vy *= 0.4;
      this.radius = 20;
    }
  }

  update() {
    this.x += this.vx;
    this.y += this.vy;
    this.life--;
    if (this.type === 3 && !this.isEnemy) this.radius += 0.4;
  }

  draw(ctx: CanvasRenderingContext2D) {
    if (this.type === 3) {
      const grad = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, this.radius);
      grad.addColorStop(0, '#f97316');
      grad.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = this.isEnemy ? '#f87171' : '#22d3ee';
      ctx.shadowBlur = this.isEnemy ? 0 : 10;
      ctx.shadowColor = '#22d3ee';
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }
}

class Enemy {
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  speed: number;
  radius: number;
  color: string;
  score: number;
  angle: number = 0;

  constructor(width: number, height: number, wave: number) {
    const side = Math.floor(Math.random() * 4);
    if (side === 0) { this.x = Math.random() * width; this.y = -50; }
    else if (side === 1) { this.x = width + 50; this.y = Math.random() * height; }
    else if (side === 2) { this.x = Math.random() * width; this.y = height + 50; }
    else { this.x = -50; this.y = Math.random() * height; }

    const rand = Math.random();
    if (wave > 5 && rand < 0.15) { // Tank
      this.hp = 80 + wave * 10;
      this.speed = 0.8 + wave * 0.05;
      this.radius = 28;
      this.color = '#d946ef';
      this.score = 30;
    } else if (wave > 3 && rand < 0.3) { // Fast
      this.hp = 15 + wave * 3;
      this.speed = 3 + wave * 0.15;
      this.radius = 12;
      this.color = '#fbbf24';
      this.score = 15;
    } else { // Normal
      this.hp = 30 + wave * 5;
      this.speed = 1.5 + wave * 0.1;
      this.radius = 18;
      this.color = '#ef4444';
      this.score = 10;
    }
    this.maxHp = this.hp;
  }

  update(playerX: number, playerY: number) {
    const dx = playerX - this.x;
    const dy = playerY - this.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist > 0) {
      this.x += (dx / dist) * this.speed;
      this.y += (dy / dist) * this.speed;
      this.angle = Math.atan2(dy, dx);
    }
  }

  draw(ctx: CanvasRenderingContext2D, frameCount: number) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);

    // Body
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.ellipse(0, 0, this.radius, this.radius * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Eyes
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(this.radius * 0.5, -5, 3, 0, Math.PI * 2);
    ctx.arc(this.radius * 0.5, 5, 3, 0, Math.PI * 2);
    ctx.fill();

    // Legs
    ctx.strokeStyle = this.color;
    ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(0, i * 8);
      ctx.lineTo(-15, i * 12 + Math.sin(frameCount * 0.2 + i) * 5);
      ctx.stroke();
    }
    ctx.restore();

    // HP Bar
    if (this.hp < this.maxHp) {
      const width = 40;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(this.x - width/2, this.y - this.radius - 12, width, 4);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(this.x - width/2, this.y - this.radius - 12, width * (this.hp / this.maxHp), 4);
    }
  }
}

// --- Main Component ---

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gameState, setGameState] = useState<'IDLE' | 'PLAYING' | 'GAMEOVER'>('IDLE');
  const [selectedMech, setSelectedMech] = useState<MechType>('assault');
  const [stats, setStats] = useState({ hp: 100, maxHp: 100, shield: 50, maxShield: 50, score: 0, wave: 1, kills: 0 });
  const [cds, setCds] = useState<[number, number, number]>([0, 0, 0]);

  // Game Engine Refs
  const engineRef = useRef({
    player: { x: 0, y: 0, radius: 25, speed: 0, angle: 0, shieldRegen: 0 },
    enemies: [] as Enemy[],
    bullets: [] as Bullet[],
    particles: [] as Particle[],
    keys: {} as Record<string, boolean>,
    cooldowns: [0, 0, 0] as [number, number, number],
    frameCount: 0,
    spawnTimer: 0,
    enemiesSpawnedInWave: 0,
    joystick: { active: false, x: 0, y: 0 }
  });

  const startGame = (type: MechType) => {
    setSelectedMech(type);
    const cfg = MECH_CONFIGS[type];
    setStats({ hp: cfg.hp, maxHp: cfg.hp, shield: cfg.shield, maxShield: cfg.shield, score: 0, wave: 1, kills: 0 });
    setCds([0, 0, 0]);
    
    // Reset Engine
    const engine = engineRef.current;
    if (canvasRef.current) {
      engine.player = { 
        x: canvasRef.current.width / 2, 
        y: canvasRef.current.height / 2, 
        radius: 25, 
        speed: cfg.speed, 
        angle: 0,
        shieldRegen: 0
      };
    }
    engine.enemies = [];
    engine.bullets = [];
    engine.particles = [];
    engine.cooldowns = [0, 0, 0];
    engine.frameCount = 0;
    engine.spawnTimer = 0;
    engine.enemiesSpawnedInWave = 0;
    
    setGameState('PLAYING');
  };

  const handleAttack = useCallback((idx: number) => {
    if (gameState !== 'PLAYING') return;
    const engine = engineRef.current;
    if (engine.cooldowns[idx] > 0) return;

    const cfg = MECH_CONFIGS[selectedMech];
    engine.cooldowns[idx] = cfg.cooldowns[idx] * 2; // Simple scaling

    const p = engine.player;
    if (idx === 0) { // Single / Burst
      engine.bullets.push(new Bullet(p.x, p.y, p.angle, 1));
      if (selectedMech === 'assault') {
        setTimeout(() => engine.bullets.push(new Bullet(p.x, p.y, p.angle, 1)), 100);
      }
    } else if (idx === 1) { // Spread
      const count = selectedMech === 'heavy' ? 7 : 5;
      const spread = Math.PI / 4;
      for (let i = 0; i < count; i++) {
        const angle = p.angle - spread/2 + (spread/(count-1)) * i;
        engine.bullets.push(new Bullet(p.x, p.y, angle, 2));
      }
    } else if (idx === 2) { // Boom
      engine.bullets.push(new Bullet(p.x, p.y, p.angle, 3));
    }
  }, [gameState, selectedMech]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      engineRef.current.keys[e.key.toLowerCase()] = true;
      if (e.key === 'j' || e.key === '1') handleAttack(0);
      if (e.key === 'k' || e.key === '2') handleAttack(1);
      if (e.key === 'l' || e.key === '3') handleAttack(2);
    };
    const handleKeyUp = (e: KeyboardEvent) => engineRef.current.keys[e.key.toLowerCase()] = false;

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [handleAttack]);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    let animationFrameId: number;

    const loop = () => {
      const engine = engineRef.current;
      const cfg = MECH_CONFIGS[selectedMech];
      
      // 1. Logic Update
      engine.frameCount++;
      
      // CoolDowns
      engine.cooldowns = engine.cooldowns.map(c => Math.max(0, c - 1)) as [number, number, number];
      if (engine.frameCount % 10 === 0) {
        setCds(engine.cooldowns.map((c, i) => Math.round(c / (cfg.cooldowns[i] * 2) * 100)) as any);
      }

      // Player Movement
      let dx = 0, dy = 0;
      if (engine.keys['w'] || engine.keys['arrowup']) dy -= 1;
      if (engine.keys['s'] || engine.keys['arrowdown']) dy += 1;
      if (engine.keys['a'] || engine.keys['arrowleft']) dx -= 1;
      if (engine.keys['d'] || engine.keys['arrowright']) dx += 1;
      
      if (engine.joystick.active) {
        dx = engine.joystick.x;
        dy = engine.joystick.y;
      }

      const p = engine.player;
      if (dx !== 0 || dy !== 0) {
        const len = Math.sqrt(dx*dx + dy*dy);
        p.x += (dx/len) * p.speed;
        p.y += (dy/len) * p.speed;
        p.angle = Math.atan2(dy, dx);
      }
      p.x = Math.max(p.radius, Math.min(canvas.width - p.radius, p.x));
      p.y = Math.max(p.radius, Math.min(canvas.height - p.radius, p.y));

      // Shield Regen
      p.shieldRegen++;
      if (p.shieldRegen > 120 && stats.shield < stats.maxShield) {
        setStats(s => ({ ...s, shield: Math.min(s.maxShield, s.shield + 0.2) }));
      }

      // Spawning
      engine.spawnTimer++;
      const enemiesPerWave = 5 + stats.wave * 3;
      if (engine.enemiesSpawnedInWave < enemiesPerWave && engine.spawnTimer > Math.max(30, 100 - stats.wave * 4)) {
        engine.enemies.push(new Enemy(canvas.width, canvas.height, stats.wave));
        engine.enemiesSpawnedInWave++;
        engine.spawnTimer = 0;
      }

      if (engine.enemiesSpawnedInWave >= enemiesPerWave && engine.enemies.length === 0) {
        setStats(s => ({ ...s, wave: s.wave + 1 }));
        engine.enemiesSpawnedInWave = 0;
      }

      // 2. Clear & Draw BG
      ctx.fillStyle = '#020617';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      
      // Starfield
      ctx.fillStyle = '#fff';
      for (let i = 0; i < 30; i++) {
        const x = (Math.sin(i * 132.1 + engine.frameCount * 0.001) * 0.5 + 0.5) * canvas.width;
        const y = (Math.cos(i * 421.7 + engine.frameCount * 0.002) * 0.5 + 0.5) * canvas.height;
        ctx.globalAlpha = Math.sin(engine.frameCount * 0.04 + i) * 0.2 + 0.5;
        ctx.fillRect(x, y, 1.5, 1.5);
      }
      ctx.globalAlpha = 1;

      // 3. Update Entities
      engine.bullets.forEach((b, i) => {
        b.update();
        b.draw(ctx);
        if (b.life <= 0) engine.bullets.splice(i, 1);
      });

      engine.particles.forEach((pa, i) => {
        pa.update();
        pa.draw(ctx);
        if (pa.life <= 0) engine.particles.splice(i, 1);
      });

      engine.enemies.forEach((e, i) => {
        e.update(p.x, p.y);
        e.draw(ctx, engine.frameCount);

        // Enemy collision with player
        const distToPlayer = Math.hypot(e.x - p.x, e.y - p.y);
        if (distToPlayer < e.radius + p.radius) {
          handleDamage(0.5); // Constant touch damage
        }

        // Bullet collision with enemy
        engine.bullets.forEach((b, bi) => {
          if (!b.isEnemy) {
            const dist = Math.hypot(e.x - b.x, e.y - b.y);
            if (dist < e.radius + b.radius) {
              e.hp -= b.damage;
              if (b.type !== 3) engine.bullets.splice(bi, 1);
              if (e.hp <= 0) {
                engine.enemies.splice(i, 1);
                setStats(s => ({ ...s, score: s.score + e.score, kills: s.kills + 1 }));
                for(let k=0; k<8; k++) engine.particles.push(new Particle(e.x, e.y, e.color, 4));
              }
            }
          }
        });
      });

      // 4. Draw Player
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      
      // Shield
      if (stats.shield > 0) {
        ctx.beginPath();
        ctx.arc(0, 0, p.radius + 8, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(34, 211, 238, ${stats.shield / stats.maxShield * 0.4})`;
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      ctx.fillStyle = cfg.color;
      ctx.beginPath();
      ctx.moveTo(20, 0);
      ctx.lineTo(-15, 15);
      ctx.lineTo(-10, 0);
      ctx.lineTo(-15, -15);
      ctx.closePath();
      ctx.fill();
      
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fill();

      // Thrusters
      ctx.fillStyle = 'rgba(34, 211, 238, 0.6)';
      ctx.beginPath();
      ctx.moveTo(-15, 8);
      ctx.lineTo(-25 - Math.random() * 15, 0);
      ctx.lineTo(-15, -8);
      ctx.closePath();
      ctx.fill();

      ctx.restore();

      animationFrameId = requestAnimationFrame(loop);
    };

    const handleDamage = (amt: number) => {
      setStats(prev => {
        let { hp, shield } = prev;
        if (shield > 0) {
          if (shield >= amt) { shield -= amt; amt = 0; }
          else { amt -= shield; shield = 0; }
        }
        hp -= amt;
        engineRef.current.player.shieldRegen = 0;
        if (hp <= 0) setGameState('GAMEOVER');
        return { ...prev, hp, shield };
      });
    };

    loop();

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', resize);
    };
  }, [gameState, selectedMech]);

  const [joyOffset, setJoyOffset] = useState({ x: 0, y: 0 });

  const handleJoystickTouch = (e: React.TouchEvent | React.MouseEvent) => {
    if (gameState !== 'PLAYING') return;
    const engine = engineRef.current;
    
    // Get touch/mouse coordination
    let clientX, clientY;
    if ('touches' in e) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      // For mouse testing
      if (e.type === 'mousedown' || (e.type === 'mousemove' && (e as any).buttons === 1)) {
        clientX = (e as any).clientX;
        clientY = (e as any).clientY;
      } else return;
    }

    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    
    let dx = clientX - centerX;
    let dy = clientY - centerY;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const maxDist = rect.width / 2;

    if (dist > maxDist) {
      dx = (dx / dist) * maxDist;
      dy = (dy / dist) * maxDist;
    }

    setJoyOffset({ x: dx, y: dy });
    engine.joystick = { 
      active: true, 
      x: dx / maxDist, 
      y: dy / maxDist 
    };
  };

  const stopJoystick = () => {
    setJoyOffset({ x: 0, y: 0 });
    engineRef.current.joystick = { active: false, x: 0, y: 0 };
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden font-sans touch-none">
      <canvas ref={canvasRef} className="block" />

      {/* --- HUD --- */}
      {gameState === 'PLAYING' && (
        <div className="absolute inset-0 pointer-events-none p-4 select-none">
          {/* Top Left: Stats */}
          <div className="glass-panel p-4 w-64 pointer-events-auto">
            <div className="flex items-center gap-2 text-cyan-400 mb-4">
              <Zap size={18} className="animate-pulse" />
              <span className="font-mono text-sm tracking-widest">{MECH_CONFIGS[selectedMech].name}</span>
            </div>
            
            <div className="space-y-3">
              <div className="space-y-1">
                <div className="flex justify-between text-[10px] uppercase font-bold text-gray-400">
                  <div className="flex items-center gap-1"><Heart size={10} className="text-red-500" /> Integrity</div>
                  <span>{Math.ceil(stats.hp)}%</span>
                </div>
                <div className="h-1.5 w-full bg-gray-900 rounded-full overflow-hidden border border-gray-800">
                  <motion.div 
                    initial={false}
                    animate={{ width: `${(stats.hp/stats.maxHp)*100}%` }}
                    className="h-full bg-gradient-to-r from-red-600 to-red-400"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[10px] uppercase font-bold text-gray-400">
                  <div className="flex items-center gap-1"><Shield size={10} className="text-cyan-500" /> Barrier</div>
                  <span>{Math.ceil(stats.shield)}%</span>
                </div>
                <div className="h-1.5 w-full bg-gray-900 rounded-full overflow-hidden border border-gray-800">
                  <motion.div 
                    initial={false}
                    animate={{ width: `${(stats.shield/stats.maxShield)*100}%` }}
                    className="h-full bg-gradient-to-r from-cyan-600 to-cyan-400" 
                  />
                </div>
              </div>
            </div>

            <div className="mt-4 flex justify-between items-center text-[10px] text-gray-500 font-mono">
              <div className="flex items-center gap-1"><Skull size={12} /> {stats.kills} KILLS</div>
              <div>SCORE: {stats.score}</div>
            </div>
          </div>

          {/* Top Right: Wave */}
          <div className="absolute top-4 right-4 text-right">
            <div className="text-xs font-mono text-cyan-500/70 tracking-widest mb-1">WARNING: CLUSTER DETECTED</div>
            <div className="text-4xl font-mono neon-text font-bold">WAVE {stats.wave}</div>
          </div>

          {/* Mobile UI: Joystick */}
          <div className="absolute bottom-12 left-12 pointer-events-auto">
            <div 
              onPointerDown={handleJoystickTouch}
              onPointerMove={handleJoystickTouch}
              onPointerUp={stopJoystick}
              onPointerLeave={stopJoystick}
              className="w-32 h-32 rounded-full border-2 border-cyan-500/20 bg-cyan-400/5 flex items-center justify-center touch-none"
            >
               <motion.div 
                 animate={{ x: joyOffset.x, y: joyOffset.y }}
                 transition={{ type: 'spring', damping: 15, stiffness: 200 }}
                 className="w-14 h-14 rounded-full bg-cyan-500 shadow-[0_0_20px_rgba(6,182,212,0.8)] border-2 border-cyan-300/40" 
               />
            </div>
          </div>

          <div className="absolute bottom-12 right-12 pointer-events-auto flex flex-col gap-4">
             <button onPointerDown={() => handleAttack(0)} className="w-16 h-16 rounded-full glass-panel flex items-center justify-center hover:bg-cyan-500/20 active:scale-90 transition-transform">
               <div className="relative pointer-events-none">
                <Crosshair className="text-cyan-400" />
                <div style={{ height: `${cds[0]}%` }} className="absolute inset-0 bg-black/60 rounded-full" />
               </div>
             </button>
             <button onPointerDown={() => handleAttack(1)} className="w-16 h-16 rounded-full glass-panel flex items-center justify-center hover:bg-emerald-500/20 active:scale-90 transition-transform">
                <div className="relative pointer-events-none">
                  <Sword className="text-emerald-400" />
                  <div style={{ height: `${cds[1]}%` }} className="absolute inset-0 bg-black/60 rounded-full" />
                </div>
             </button>
             <button onPointerDown={() => handleAttack(2)} className="w-20 h-20 rounded-full glass-panel border-purple-500/40 flex items-center justify-center hover:bg-purple-500/20 active:scale-90 transition-transform mb-2">
                <div className="relative pointer-events-none">
                  <Bomb className="text-purple-400" size={32} />
                  <div style={{ height: `${cds[2]}%` }} className="absolute inset-0 bg-black/60 rounded-full" />
                </div>
             </button>
          </div>
        </div>
      )}

      {/* --- Overlay Screens --- */}
      <AnimatePresence>
        {gameState === 'IDLE' && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm"
          >
            <div className="max-w-4xl w-full p-8 text-center">
              <motion.div 
                initial={{ y: -50 }}
                animate={{ y: 0 }}
                className="mb-12"
              >
                <h1 className="text-6xl font-mono font-bold tracking-tighter neon-text mb-4">MECHA vs ZERG</h1>
                <p className="text-gray-400 font-mono tracking-widest text-sm uppercase">选择你的战机进行机甲部署</p>
              </motion.div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {(Object.entries(MECH_CONFIGS) as [MechType, MechConfig][]).map(([type, cfg]) => (
                  <motion.div
                    key={type}
                    whileHover={{ scale: 1.05, borderColor: cfg.color }}
                    onClick={() => startGame(type)}
                    className={`cursor-pointer group p-6 glass-panel border-2 transition-all ${selectedMech === type ? 'border-cyan-500' : 'border-gray-800'}`}
                  >
                    <div className="w-16 h-16 mx-auto mb-4 flex items-center justify-center rounded-2xl bg-gray-900 group-hover:bg-opacity-50 transition-colors" style={{ color: cfg.color }}>
                      {type === 'assault' && <Zap size={40} />}
                      {type === 'heavy' && <Shield size={40} />}
                      {type === 'blast' && <Bomb size={40} />}
                    </div>
                    <h3 className="text-xl font-mono font-bold mb-2">{cfg.name}</h3>
                    <div className="text-xs text-cyan-500/70 mb-4 font-bold">{cfg.ability}</div>
                    
                    <div className="space-y-2 text-[10px] text-gray-400 uppercase font-bold text-left">
                      <div className="flex justify-between items-center">
                        <span>Speed</span>
                        <div className="w-20 h-1 bg-gray-900 rounded-full"><div className="h-full bg-cyan-500" style={{ width: `${(cfg.speed/6)*100}%` }} /></div>
                      </div>
                      <div className="flex justify-between items-center">
                        <span>Durability</span>
                        <div className="w-20 h-1 bg-gray-900 rounded-full"><div className="h-full bg-cyan-500" style={{ width: `${(cfg.hp/200)*100}%` }} /></div>
                      </div>
                    </div>

                    <div className="mt-6 flex items-center justify-center gap-1 text-[10px] text-cyan-400 opacity-0 group-hover:opacity-100 transition-opacity">
                      DEPRELOY UNIT <ChevronRight size={12} />
                    </div>
                  </motion.div>
                ))}
              </div>

              <div className="mt-12 text-gray-500 font-mono text-[10px] uppercase tracking-[0.3em]">
                WASD TO MOVE • 1-3 ATTACK • JKL SKILLS
              </div>
            </div>
          </motion.div>
        )}

        {gameState === 'GAMEOVER' && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="absolute inset-0 z-50 flex items-center justify-center bg-red-950/40 backdrop-blur-lg"
          >
            <div className="glass-panel border-red-500/50 p-12 text-center max-w-md w-full mx-4 shadow-[0_0_100px_rgba(239,68,68,0.2)]">
              <h2 className="text-5xl font-mono font-bold text-red-500 mb-2">机甲被毁</h2>
              <div className="text-xs text-red-400/60 font-mono tracking-widest mb-8 uppercase">UNIT DEPLOYMENT TERMINATED</div>

              <div className="grid grid-cols-2 gap-4 mb-8">
                <div className="glass-panel bg-black/40 p-4">
                  <div className="text-[10px] text-gray-500 font-bold mb-1">SCORE</div>
                  <div className="text-2xl font-mono">{stats.score}</div>
                </div>
                <div className="glass-panel bg-black/40 p-4">
                  <div className="text-[10px] text-gray-500 font-bold mb-1">WAVES</div>
                  <div className="text-2xl font-mono">{stats.wave}</div>
                </div>
              </div>

              <button 
                onClick={() => setGameState('IDLE')}
                className="w-full py-4 bg-red-600 hover:bg-red-500 text-white font-mono font-bold rounded-xl transition-all flex items-center justify-center gap-2 group"
              >
                <RotateCcw className="group-hover:rotate-180 transition-transform duration-500" />
                重新部署机甲
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="hidden">
        <Gamepad2 />
      </div>
    </div>
  );
}
