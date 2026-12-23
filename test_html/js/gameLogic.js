// test_html/js/gameLogic.js
// Complete Redboy - Chapter 1 mission state machine, inventory, dialogues,
// dynamic fog progression, funny ghost side-tasks, and 3-boss + 10-bar Chant climax.

import { sfx } from './audio.js';

export const INTRO_BEATS = [
  'Gaon mein sab khush the... par ek Purnima ki raat sab badal gaya.',
  'Seth ki masoom beti, cinema theater se laut rahi thi — tabhi sadak kinare khade Peepal ke ped ne uspar saaya daal diya.',
  'Uske baad se Haveli aur Jungle mein gehra neela kohra (fog) chha gaya hai, aur ajeeb aatmayein ghoom rahi hain.',
  'Gaon ke bujurg Baba ne Redboy ko bulaya hai. sirf uske paas himmat hai — aur ek purani torch.',
  'Suraksha ka Locket banao, Mantra Book dhoondo, aur Purnima ki raat apni dost ko azaad karao!'
];

export const FOG_ZONE_CONFIGS = [
  { id: 1, name: 'Zone 1: Gaon & Baba (Light)', color: 0x050916, near: 14, far: 48, density: 0.018 },
  { id: 2, name: 'Zone 2: Chauraha & Mandir (Med)', color: 0x040814, near: 10, far: 40, density: 0.024 },
  { id: 3, name: 'Zone 3: Deep Jungle & Theater', color: 0x040611, near: 8, far: 34, density: 0.03 },
  { id: 4, name: 'Zone 4: Purnima Boss Arena', color: 0x160309, near: 5, far: 28, density: 0.036 }
];

export function createInitialGameState() {
  return {
    started: false,
    ended: false,
    defeated: false,
    hp: 100,
    maxHp: 100,
    torchOn: true,
    dodgeTimer: 0,
    dodgeCooldown: 0,
    invulnTimer: 0,
    fogZoneUnlocked: 1,
    currentFogZone: 1,
    warmEmotionShift: 0, // >0 shifts ambient warmer during photo reveal & ending
    mission: 1,
    step: 'talk_baba_1',
    inventory: {
      coins: 0,
      rakh: 5,
      paani: 5,
      diary: false,
      material01: false,
      ratna: false,
      mantraBook: false,
      lockets: false,
      photo: false
    },
    funnyGreeted: new Set(),
    psychicPaid: false,
    // Combat / Boss states
    activeEnemy: null, // { id, name, hp, maxHp, stunned, telegraph, attackTimer, isChudail }
    enemies: {
      ghost_main_info: { name: 'MAIN INFO ATMA', hp: 160, maxHp: 160, alive: true, stun: 0, telegraph: 0, timer: 2.0, damage: 18 },
      boss_sub_01: { name: 'CHHAYA RAKSHAK', hp: 200, maxHp: 200, alive: true, stun: 0, telegraph: 0, timer: 1.9, damage: 22 },
      boss_sub_02: { name: 'JUNGLE SAAYA', hp: 210, maxHp: 210, alive: true, stun: 0, telegraph: 0, timer: 1.8, damage: 24 },
      char_main_chudail: { name: 'MAIN CHUDAIL', hp: 320, maxHp: 320, alive: true, stun: 0, telegraph: 0, timer: 1.7, damage: 28 }
    },
    chantCount: 0,
    chantReadyToSeal: false,
    dialogueQueue: [],
    currentDialogue: null
  };
}

export class GameLogic {
  constructor(hooks = {}) {
    this.hooks = hooks; // { onToast, onDialogue, onFogUnlock, onBossUpdate, onEnding, onRefill }
    this.state = createInitialGameState();
  }

  reset() {
    this.state = createInitialGameState();
    this._syncUi();
  }

  queueDialogue(lines, onComplete = null, emotional = false) {
    this.state.dialogueQueue = lines.map((l) => ({ ...l, emotional: Boolean(emotional || l.emotional) }));
    this._onDialogueComplete = onComplete;
    this.advanceDialogue();
  }

  advanceDialogue() {
    if (this.state.dialogueQueue.length === 0) {
      this.state.currentDialogue = null;
      this.hooks.onDialogue?.(null);
      if (this._onDialogueComplete) {
        const cb = this._onDialogueComplete;
        this._onDialogueComplete = null;
        cb();
      }
      this._syncUi();
      return;
    }
    this.state.currentDialogue = this.state.dialogueQueue.shift();
    if (this.state.currentDialogue.emotional) {
      this.state.warmEmotionShift = 1.0;
    }
    this.hooks.onDialogue?.(this.state.currentDialogue);
    this._syncUi();
  }

  getObjective() {
    const s = this.state;
    switch (s.step) {
      case 'talk_baba_1':
        return { mission: 'MISSION 1', text: 'Meet Baba outside his Hut (Jungle Safe Edge).', target: [25, 0, 14.5], label: 'TALK' };
      case 'find_diary':
        return { mission: 'MISSION 1', text: 'Find Seth ki Beti’s Diary inside the Haveli.', target: [-4.4, 0, -25.2], label: 'PICK UP' };
      case 'meet_info_atma':
        return { mission: 'MISSION 2', text: 'Pass Funny Ghosts & defeat Main Info Atma (Torch/Rakh/Paani).', target: [44, 0, -2], label: 'FIGHT' };
      case 'pickup_material':
        return { mission: 'MISSION 2', text: 'Collect Locket Material 01 dropped by the Spirit.', target: [44, 0, -2], label: 'COLLECT' };
      case 'pickup_ratna':
        return { mission: 'MISSION 3', text: 'Enter Central Chauraha & grab the glowing Ratna Stone.', target: [64.5, 0, -20.2], label: 'PICK UP' };
      case 'return_baba_ratna':
        return { mission: 'MISSION 3', text: 'Bring the Ratna Stone back to Baba.', target: [25, 0, 14.5], label: 'TALK' };
      case 'pickup_mantra':
        return { mission: 'MISSION 3', text: 'Follow Chauraha Signboard to Jungle Mandir & take Mantra Book.', target: [70, 0, -18.5], label: 'PICK UP' };
      case 'return_baba_lockets':
        return { mission: 'MISSION 4', text: 'Return to Baba for the 2 Protection Lockets & Photo.', target: [25, 0, 14.5], label: 'TALK' };
      case 'talk_saheli':
        return { mission: 'MISSION 5', text: 'Talk to Saheli in Gaon Chowk to unlock Theater Road.', target: [3.5, 0, 2.2], label: 'TALK' };
      case 'talk_psychic':
        return { mission: 'MISSION 5', text: 'Visit Psychic Dost near Theater Giant Peepal Tree (pay coins).', target: [-19.5, 0, 2.0], label: 'PAY 3🪙' };
      case 'boss_sub_01':
        return { mission: 'MISSION 6', text: 'Defeat Sub-Boss 1: Chhaya Rakshak (Boss Arena).', target: [71, 0, 16], label: 'FIGHT' };
      case 'boss_sub_02':
        return { mission: 'MISSION 6', text: 'Defeat Sub-Boss 2: Jungle Saaya (Boss Arena).', target: [77, 0, 16], label: 'FIGHT' };
      case 'boss_chudail':
        return {
          mission: 'FINAL BOSS',
          text: s.chantReadyToSeal
            ? 'Chudail weakened! Tap PUT LOCKET to seal the curse!'
            : 'Dodge attacks, stun with TORCH, and CHANT (0/10 → 10/10)!',
          target: [74, 0, 20.5],
          label: s.chantReadyToSeal ? 'PUT LOCKET' : 'CHANT'
        };
      default:
        return { mission: 'COMPLETE', text: 'Chapter 1 Cleared!', target: [0, 0, 0], label: '' };
    }
  }

  unlockFog(zoneNum, msg) {
    if (zoneNum > this.state.fogZoneUnlocked) {
      this.state.fogZoneUnlocked = zoneNum;
      sfx.fogClear();
      this.hooks.onFogUnlock?.(zoneNum);
      this.hooks.onToast?.(msg || `Fog Zone ${zoneNum} Cleared!`);
      this._syncUi();
    }
  }

  collectCoin() {
    this.state.inventory.coins += 1;
    sfx.coinChime();
    this.hooks.onToast?.(`+1 Coin! (Total: ${this.state.inventory.coins})`);
    this._syncUi();
  }

  // Triggered when player taps INTERACT near an NPC, ghost, or item
  interactWith(entityId) {
    const s = this.state;

    // Friendly Funny Ghosts (available anytime for charm + bonus Coins!)
    if (entityId.startsWith('ghost_funny_')) {
      if (!s.funnyGreeted.has(entityId)) {
        s.funnyGreeted.add(entityId);
        s.inventory.coins += 2;
        s.inventory.rakh = Math.min(9, s.inventory.rakh + 1);
        sfx.coinChime();
        const jokes = {
          ghost_funny_01: 'Hi Redboy! Main bas shaanti se hawa kha raha tha. Ye lo 2 coins aur thodi rakh!',
          ghost_funny_02: 'Booo! Haha darr gaye kya? Main friendly atma hoon. Rasta seedha Chauraha jaata hai!',
          ghost_funny_03: 'Main akela tha... hi bolne ke liye shukriya! Ye coins rakh lo, kaam aayenge.'
        };
        this.queueDialogue([
          { speaker: 'Friendly Atma', text: jokes[entityId] || 'Hello dost! Ye lo coins!' }
        ]);
      } else {
        this.hooks.onToast?.('Friendly Atma waves cheerfully! 👋');
      }
      return;
    }

    if (entityId === 'char_baba') {
      if (s.step === 'talk_baba_1') {
        this.queueDialogue([
          { speaker: 'Baba', text: 'Redboy beta! Seth ki beti par Peepal ki buri aatma ka saaya hai.' },
          { speaker: 'Baba', text: 'Sabse pehle Haveli jaakar uski PURANI DIARY dhoond la. Usme raaz chhupa hai!' }
        ], () => { s.step = 'find_diary'; s.mission = 1; this._syncUi(); });
      } else if (s.step === 'return_baba_ratna') {
        this.queueDialogue([
          { speaker: 'Baba', text: 'Shabash! Locket Material aur Ratna dono mil gaye. Ab ek aakhri cheez chahiye...' },
          { speaker: 'Baba', text: 'Central Chauraha ke signboard ko follow karo aur Jungle Mandir se MANTRA BOOK le aao!' }
        ], () => { s.step = 'pickup_mantra'; s.inventory.rakh = 6; s.inventory.paani = 6; this._syncUi(); });
      } else if (s.step === 'return_baba_lockets') {
        s.inventory.lockets = true;
        s.inventory.photo = true;
        s.inventory.rakh = 8;
        s.inventory.paani = 8;
        sfx.mantraBell();
        this.queueDialogue([
          { speaker: 'Baba', text: 'Ye lo 2 Golden Protection Lockets — ek tumhare liye, aur ek uske gale mein daalne ke liye.' },
          {
            speaker: 'Emotional Reveal — Photo Frame',
            text: '"Itni masoom hasi... school ki best friend! Main tujhe waapas le aaunga."',
            emotional: true
          },
          { speaker: 'Baba', text: 'Ab Gaon mein SAHELI se milo — woh tumhe Theater Road ka raasta batayegi!' }
        ], () => {
          s.step = 'talk_saheli';
          s.mission = 5;
          this.unlockFog(3, 'Fog Zone 3 Unlocked — Saheli & Theater Road!');
          this._syncUi();
        }, true);
      } else {
        this.queueDialogue([{ speaker: 'Baba', text: 'Himmat mat haarna beta! Torch, Rakh aur Paani hamesha ready rakhna.' }]);
      }
      return;
    }

    if (entityId === 'prop_diary' && s.step === 'find_diary') {
      s.inventory.diary = true;
      sfx.mantraBell();
      this.queueDialogue([
        { speaker: 'Diary Clue', text: '"Purnima ki raat se pehle sirf ek khas Suraksha Locket aur Mantra mujhe bacha sakta hai..."' },
        { speaker: 'Redboy', text: 'Jungle mein aatmayein iska raaz jaanti hain. Chalo Jungle path se Chauraha ki taraf!' }
      ], () => { s.step = 'meet_info_atma'; s.mission = 2; this._syncUi(); });
      return;
    }

    if (entityId === 'prop_locket_material_01' && s.step === 'pickup_material') {
      s.inventory.material01 = true;
      sfx.coinChime();
      this.unlockFog(2, 'Fog Zone 2 Cleared — Central Chauraha & Mandir Open!');
      this.queueDialogue([
        { speaker: 'Locket Material 01', text: 'Mystic herb & metal mil gaya! Ab gehra fog hat chuka hai.' },
        { speaker: 'Redboy', text: 'Signboard follow karke Mandir trail par jao aur Ratna Stone uthao!' }
      ], () => { s.step = 'pickup_ratna'; s.mission = 3; this._syncUi(); });
      return;
    }

    if (entityId === 'prop_locket_stone' && s.step === 'pickup_ratna') {
      s.inventory.ratna = true;
      sfx.mantraBell();
      this.hooks.onToast?.('Collected Ratna Stone! Return to Baba.');
      s.step = 'return_baba_ratna';
      this._syncUi();
      return;
    }

    if (entityId === 'prop_mantra_book' && s.step === 'pickup_mantra') {
      s.inventory.mantraBook = true;
      sfx.mantraBell();
      this.queueDialogue([
        { speaker: 'Mantra Book', text: 'Prachin Mantra Book mil gayi! Ab 10-bar Mantra Chant se Chudail kamzor ho sakti hai.' }
      ], () => { s.step = 'return_baba_lockets'; s.mission = 4; this._syncUi(); });
      return;
    }

    if (entityId === 'npc_saheli' && s.step === 'talk_saheli') {
      this.queueDialogue([
        { speaker: 'Saheli', text: 'Redboy! Wo cinema theater se laut rahi thi jab Peepal ke ped ke paas achanak ruk gayi...' },
        { speaker: 'Saheli', text: 'Wahan mera ek Psychic Dost hai. Use thode Coins dena, woh pura sach bata dega!' }
      ], () => { s.step = 'talk_psychic'; this._syncUi(); });
      return;
    }

    if (entityId === 'npc_seth') {
      this.queueDialogue([{ speaker: 'Seth Ji (Papa)', text: 'Beta meri beti ko bacha lo... poora gaon tumhare saath hai!' }]);
      return;
    }

    if (entityId === 'char_psychic_dost' && s.step === 'talk_psychic') {
      if (s.inventory.coins < 3 && !s.psychicPaid) {
        // Give friendly hint + top-up coins if stuck
        s.inventory.coins = 3;
        this.hooks.onToast?.('Found 3 stray coins near the road!');
      }
      if (!s.psychicPaid) {
        s.inventory.coins = Math.max(0, s.inventory.coins - 3);
        s.psychicPaid = true;
        sfx.coinChime();
      }
      this.queueDialogue([
        { speaker: 'Psychic Dost', text: '3 Coins mil gaye! Suno sach — is Peepal ke ped ke neeche bhatki hui Chudail rehti hai.' },
        { speaker: 'Psychic Dost', text: 'Aaj PURNIMA KI RAAT hai! Final Boss Arena mein 2 shadow rakshak aur phir Main Chudail hogi.' },
        { speaker: 'Psychic Dost', text: 'Chudail ko Torch se stun karo, Dodge karo, aur 10 baar MANTRA CHANT karke Locket pehna do!' }
      ], () => {
        s.step = 'boss_sub_01';
        s.mission = 6;
        s.hp = s.maxHp;
        s.inventory.rakh = 10;
        s.inventory.paani = 10;
        this.unlockFog(4, 'PURNIMA NIGHT! Crimson Boss Arena Unlocked!');
        this._syncUi();
      });
      return;
    }

    if (entityId === 'char_main_chudail' && s.step === 'boss_chudail' && s.chantReadyToSeal) {
      sfx.victoryChord();
      s.ended = true;
      s.warmEmotionShift = 1.0;
      this.hooks.onEnding?.();
    }
  }

  // Player actions (Torch, Dodge, Rakh, Paani, Chant)
  toggleTorch() {
    this.state.torchOn = !this.state.torchOn;
    sfx.torchClick();
    return this.state.torchOn;
  }

  triggerDodge() {
    if (this.state.dodgeCooldown > 0) return false;
    this.state.dodgeTimer = 0.42;
    this.state.dodgeCooldown = 0.9;
    this.state.invulnTimer = 0.55;
    sfx.dodgeWhoosh();
    return true;
  }

  damageActiveEnemy(amount, kind = 'rakh', stunSec = 0) {
    const s = this.state;
    const id = s.step === 'meet_info_atma' ? 'ghost_main_info'
      : s.step === 'boss_sub_01' ? 'boss_sub_01'
      : s.step === 'boss_sub_02' ? 'boss_sub_02'
      : s.step === 'boss_chudail' ? 'char_main_chudail'
      : null;
    if (!id) return false;
    const e = s.enemies[id];
    if (!e || !e.alive) return false;

    if (kind === 'rakh') {
      if (s.inventory.rakh <= 0) { this.hooks.onToast?.('No Rakh left! Use Torch or Paani!'); return false; }
      s.inventory.rakh--;
      sfx.rakhBurst();
    } else if (kind === 'paani') {
      if (s.inventory.paani <= 0) { this.hooks.onToast?.('No Paani left! Use Torch or Rakh!'); return false; }
      s.inventory.paani--;
      sfx.paaniSplash();
    }

    e.hp = Math.max(0, e.hp - amount);
    if (stunSec > 0) e.stun = Math.max(e.stun, stunSec);
    e.telegraph = 0;

    if (e.hp <= 0 && !s.enemies[id].isChudailFinal) {
      if (id === 'char_main_chudail') {
        s.chantCount = 10;
        s.chantReadyToSeal = true;
        this.hooks.onToast?.('Chudail is weak! Move close & tap PUT LOCKET!');
      } else {
        e.alive = false;
        sfx.mantraBell();
        if (id === 'ghost_main_info') {
          s.step = 'pickup_material';
          this.hooks.onToast?.('Main Info Atma defeated! Grab Locket Material 01!');
        } else if (id === 'boss_sub_01') {
          s.step = 'boss_sub_02';
          s.hp = Math.min(s.maxHp, s.hp + 25);
          this.hooks.onToast?.('Chhaya Rakshak banished! Face Jungle Saaya!');
        } else if (id === 'boss_sub_02') {
          s.step = 'boss_chudail';
          s.hp = Math.min(s.maxHp, s.hp + 30);
          this.hooks.onToast?.('Jungle Saaya defeated! MAIN CHUDAI appears!');
        }
      }
    }
    this._syncUi();
    return true;
  }

  performChant() {
    const s = this.state;
    if (s.step !== 'boss_chudail') return false;
    if (s.chantReadyToSeal) {
      this.interactWith('char_main_chudail');
      return true;
    }
    s.chantCount = Math.min(10, s.chantCount + 1);
    sfx.chantTone(s.chantCount);
    const e = s.enemies.char_main_chudail;
    e.hp = Math.max(10, e.hp - 16);
    e.stun = Math.max(e.stun, 0.8);
    if (s.chantCount >= 10) {
      s.chantReadyToSeal = true;
      sfx.mantraBell();
      this.hooks.onToast?.('10/10 MANTRA COMPLETE! Tap PUT LOCKET near Chudail!');
    }
    this._syncUi();
    return true;
  }

  healPlayer(amount, label = 'Prasad / Healing Water') {
    const s = this.state;
    const before = s.hp;
    s.hp = Math.min(s.maxHp, s.hp + amount);
    const gained = Math.round(s.hp - before);
    sfx.coinChime();
    this.hooks.onToast?.(`+${gained || amount} HP (${label})!`);
    this._syncUi();
  }

  damagePlayer(dmg) {
    const s = this.state;
    if (s.invulnTimer > 0 || s.ended || s.defeated) return;
    s.hp = Math.max(0, s.hp - dmg);
    s.invulnTimer = 0.65;
    sfx.horrorThud();
    this.hooks.onHit?.(dmg);
    if (s.hp <= 0) {
      s.defeated = true;
      this.hooks.onDefeat?.();
    }
    this._syncUi();
  }

  reviveFree() {
    const s = this.state;
    s.hp = s.maxHp;
    s.defeated = false;
    s.invulnTimer = 2.6;
    sfx.fogClear();
    this.hooks.onRevive?.('free');
    this.hooks.onToast?.('Revived at 100/100 HP! Enemies pushed back!');
    this._syncUi();
  }

  reviveWithCoins() {
    const s = this.state;
    if (s.inventory.coins < 2) {
      this.hooks.onToast?.('Need 2 coins! Use Free Health Revive instead.');
      return false;
    }
    s.inventory.coins -= 2;
    s.hp = s.maxHp;
    s.inventory.rakh = Math.min(12, s.inventory.rakh + 3);
    s.inventory.paani = Math.min(12, s.inventory.paani + 3);
    s.defeated = false;
    s.invulnTimer = 3.0;
    sfx.mantraBell();
    this.hooks.onRevive?.('coins');
    this.hooks.onToast?.('Full HP +3 Rakh +3 Paani! Keep fighting!');
    this._syncUi();
    return true;
  }

  restartCurrentMission() {
    const s = this.state;
    s.hp = s.maxHp;
    s.defeated = false;
    s.invulnTimer = 2.0;
    s.inventory.rakh = Math.max(s.inventory.rakh, 6);
    s.inventory.paani = Math.max(s.inventory.paani, 6);
    const activeId = s.step === 'meet_info_atma' ? 'ghost_main_info'
      : s.step === 'boss_sub_01' ? 'boss_sub_01'
      : s.step === 'boss_sub_02' ? 'boss_sub_02'
      : s.step === 'boss_chudail' ? 'char_main_chudail'
      : null;
    if (activeId && s.enemies[activeId]) {
      s.enemies[activeId].hp = s.enemies[activeId].maxHp;
      s.enemies[activeId].stun = 0;
      s.enemies[activeId].telegraph = 0;
      if (activeId === 'char_main_chudail') {
        s.chantCount = 0;
        s.chantReadyToSeal = false;
      }
    }
    sfx.fogClear();
    this.hooks.onRevive?.('restart');
    this.hooks.onToast?.('Mission restarted at full HP!');
    this._syncUi();
  }

  _syncUi() {
    this.hooks.onUiSync?.(this.state, this.getObjective());
  }
}
