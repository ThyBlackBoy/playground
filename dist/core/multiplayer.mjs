// Great Wide Naija — Supabase Profiles, Contacts, Live Chat & 3D Friends Multiplayer.
//
// Connects to Supabase Auth, Postgres (gwn_profiles, gwn_friendships, gwn_messages),
// and Supabase Realtime Presence/Broadcast for live 3D friend avatars, Public City Lobbies,
// Private Room Codes, and 1-tap Join Friend GPS. Zero new WebGL materials!

import * as THREE from 'three';
import { PALETTE, createToonRimMaterial } from './renderer.mjs';
import { latLngToLocal } from '../world/geo.mjs';
import { spawnRiggedNpcInstance, waitUntilGameplayLive } from '../world/life.mjs';

const SUPABASE_URL = 'https://hglcqllqxgphzjgndqcj.supabase.co';
const SUPABASE_KEY = 'sb_publishable_s93x5_3CI4yWhPdR1lhBPw_yH3qpLaA';
const SUPABASE_ESM = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

export const PUBLIC_ROOMS = Object.freeze([
  { code: 'LAGOS-PUBLIC', label: 'Lagos Public Lobby', lat: 6.5244, lng: 3.3792 },
  { code: 'OSHODI-NOW', label: 'Oshodi Right Now', lat: 6.5538, lng: 3.3421 },
  { code: 'IKEJA-NOW', label: 'Ikeja Right Now', lat: 6.6018, lng: 3.3515 },
  { code: 'VI-BEACH', label: 'VI Beach Party', lat: 6.4231, lng: 3.4438 },
  { code: 'ABUJA-PUBLIC', label: 'Abuja FCT Lobby', lat: 9.0579, lng: 7.4951 },
  { code: 'PH-PUBLIC', label: 'Port Harcourt Lobby', lat: 4.8156, lng: 7.0498 },
  { code: 'NIGERIA-ALL', label: 'All-Nigeria Free Roam', lat: null, lng: null }
]);

const OUTFIT_HEX = {
  explorer: 0xe8b93a,
  streetwear: 0x10a35a,
  agbada: 0x1e3f8f,
  'super-eagle': 0xc92a3e,
  harmattan: 0xd95929
};

function makeFriendCode() {
  const n = Math.floor(1000 + Math.random() * 9000);
  return `NG-${n}`;
}

// Lagos Life presence: activity feed tag under each friend (Flying over Third Mainland, At Oshodi, ...).
export function presenceActivityFor(playerPos, gpsInfo, aerialState) {
  if (aerialState?.active) {
    const place = gpsInfo?.place ? ` over ${gpsInfo.place}` : '';
    const mode = aerialState.mode === 'FLIGHT' ? (aerialState.boosting ? 'Boosting' : 'Flying') : aerialState.mode;
    return `${mode}${place}`;
  }
  if (gpsInfo?.place) return `At ${gpsInfo.place}`;
  return 'Exploring Nigeria';
}

function makeNameSprite(label, sub = '') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(15, 22, 26, 0.84)';
  ctx.beginPath();
  ctx.roundRect(8, 8, 240, 48, 12);
  ctx.fill();
  ctx.strokeStyle = '#f2b705';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#f8f4e8';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(label || 'Explorer').slice(0, 16), 128, 32);
  if (sub) {
    ctx.fillStyle = '#8ce0b2';
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillText(String(sub).slice(0, 22), 128, 49);
  }
  const tex = new THREE.CanvasTexture(c);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(2.3, 0.58, 1);
  sp.position.y = 2.25;
  return sp;
}

export function createMultiplayer({ scene, terrain, getLocalOrigin, onRemoteChange, onChatMessage }) {
  const group = new THREE.Group();
  group.name = 'RemotePlayers';
  scene.add(group);

  const skinMat = createToonRimMaterial('skin', { color: 0x5c3824, rimAlpha: 0.045 });
  const clothMat = createToonRimMaterial('propUmbrella', { color: 0xffffff, rimAlpha: 0.045 });
  const darkMat = createToonRimMaterial('propLamp', { color: PALETTE.asphalt, rimAlpha: 0.04 });

  let sb = null;
  let initPromise = null;
  let user = null;
  let profile = null;
  let roomCode = 'LAGOS-PUBLIC';
  let channel = null;
  let friends = [];
  let messages = [];
  const peers = new Map(); // id -> { group, targetPos, targetYaw, meta, lastSeen }

  let guestId = localStorage.getItem('gwn_guest_id');
  if (!guestId) {
    guestId = `guest_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem('gwn_guest_id', guestId);
  }

  async function getClient() {
    if (sb) return sb;
    if (!initPromise) {
      initPromise = import(SUPABASE_ESM)
        .then(({ createClient }) => {
          sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
            auth: { persistSession: true, autoRefreshToken: true }
          });
          return sb;
        })
        .catch(() => null);
    }
    return initPromise;
  }

  function buildPeerMesh(meta, peerObj) {
    const g = new THREE.Group();
    const tag = makeNameSprite(meta.display_name || 'Friend', meta.activity || meta.home_state || 'Nigeria');
    g.add(tag);
    // Deterministically pick one of our 8 rigged Nigerian Citizen avatars per peer ID/outfit!
    let hash = 0;
    const seed = String(meta.id || meta.display_name || meta.outfit || 'naija');
    for (let i = 0; i < seed.length; i++) hash = ((hash << 5) - hash + seed.charCodeAt(i)) | 0;
    spawnRiggedNpcInstance({ archetypeIndex: Math.abs(hash), initialMode: 'Idle' }).then((actor) => {
      if (!peers.has(peerObj.id)) return;
      g.add(actor.holder);
      peerObj.actor = actor;
    }).catch(() => {});
    return g;
  }

  function upsertPeer(peerId, payload) {
    if (!peerId || peerId === (user?.id || guestId)) return;
    let p = peers.get(peerId);
    if (!p) {
      p = {
        id: peerId,
        mesh: null,
        actor: null,
        targetPos: new THREE.Vector3(payload.x || 0, payload.y || 0, payload.z || 0),
        targetYaw: payload.yaw || 0,
        meta: payload,
        lastSeen: performance.now()
      };
      peers.set(peerId, p);
      p.mesh = buildPeerMesh(payload, p);
      group.add(p.mesh);
      p.mesh.position.copy(p.targetPos);
      onRemoteChange?.();
    }
    p.meta = { ...p.meta, ...payload };
    // Emote hop: bounce the avatar when a friend emotes
    if (payload.emote && p.mesh) {
      p.meta.emote = payload.emote;
      p.meta.emoteAt = Date.now();
      p.mesh.position.y += 0.6;
    }
    if (payload.activity && p.mesh) {
      const old = p.mesh.children[0];
      if (old && old.isSprite) {
        p.mesh.remove(old);
        if (old.material.map) old.material.map.dispose();
        old.material.dispose();
        const nt = makeNameSprite(p.meta.display_name || 'Friend', payload.activity);
        p.mesh.add(nt);
        nt.position.y = 2.25;
      }
    }
    p.lastSeen = performance.now();
    const origin = getLocalOrigin?.();
    if (terrain.realMode && origin && Number.isFinite(payload.lat) && Number.isFinite(payload.lng)) {
      const local = latLngToLocal(payload.lat, payload.lng, origin);
      p.targetPos.set(local.x, payload.y ?? terrain.height(local.x, local.z), local.z);
    } else if (Number.isFinite(payload.x) && Number.isFinite(payload.z)) {
      p.targetPos.set(payload.x, payload.y || 0, payload.z);
    }
    if (Number.isFinite(payload.yaw)) p.targetYaw = payload.yaw;
  }

  function removePeer(peerId) {
    const p = peers.get(peerId);
    if (!p) return;
    group.remove(p.mesh);
    p.mesh.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    peers.delete(peerId);
    onRemoteChange?.();
  }

  async function joinRoom(code = 'LAGOS-PUBLIC') {
    const clean = String(code || 'LAGOS-PUBLIC').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24) || 'LAGOS-PUBLIC';
    roomCode = clean;
    const client = await getClient();
    if (!client) return roomCode;

    if (channel) {
      await client.removeChannel(channel);
      channel = null;
    }
    for (const id of [...peers.keys()]) removePeer(id);

    // Load recent room messages if signed in
    if (user) {
      const { data } = await client
        .from('gwn_messages')
        .select('id, sender_id, sender_name, body, emote, created_at')
        .eq('room_code', roomCode)
        .order('created_at', { ascending: false })
        .limit(25);
      messages = (data || []).reverse();
      onChatMessage?.(null, messages);
    }

    const myId = user?.id || guestId;
    channel = client.channel(`gwn-room:${roomCode}`, {
      config: { presence: { key: myId }, broadcast: { self: false } }
    });

    channel
      .on('broadcast', { event: 'pos' }, ({ payload }) => {
        if (payload?.id) upsertPeer(payload.id, payload);
      })
      .on('broadcast', { event: 'chat' }, ({ payload }) => {
        if (!payload?.body) return;
        messages.push(payload);
        if (messages.length > 40) messages.shift();
        onChatMessage?.(payload, messages);
      })
      .on('broadcast', { event: 'emote' }, ({ payload }) => {
        if (!payload?.emote) return;
        const p = peers.get(payload.id);
        if (p) { p.meta.emote = payload.emote; p.meta.emoteAt = Date.now(); }
        onRemoteChange?.();
      })
      .on('presence', { event: 'leave' }, ({ key }) => {
        removePeer(key);
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({
            id: myId,
            display_name: profile?.display_name || 'Naija Guest',
            home_state: profile?.home_state || 'Lagos',
            outfit: profile?.outfit || 'explorer'
          });
        }
      });

    onRemoteChange?.();
    return roomCode;
  }

  async function loadMyProfile() {
    const client = await getClient();
    if (!client || !user) return null;
    const { data } = await client
      .from('gwn_profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();
    profile = data || null;
    return profile;
  }

  async function loadFriends() {
    const client = await getClient();
    if (!client || !user) return [];
    const { data: rows } = await client
      .from('gwn_friendships')
      .select('id, requester_id, addressee_id, status')
      .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`);
    if (!rows || rows.length === 0) {
      friends = [];
      return friends;
    }
    const ids = rows.map((r) => (r.requester_id === user.id ? r.addressee_id : r.requester_id));
    const { data: profs } = await client
      .from('gwn_profiles')
      .select('id, username, display_name, friend_code, home_state, outfit, last_lat, last_lng, last_place')
      .in('id', ids);
    friends = profs || [];
    onRemoteChange?.();
    return friends;
  }

  async function initSession() {
    const client = await getClient();
    if (!client) return null;
    const { data } = await client.auth.getSession();
    user = data?.session?.user || null;
    if (user) {
      await loadMyProfile();
      await loadFriends();
    }
    await joinRoom(roomCode);
    onRemoteChange?.();
    return profile;
  }

  async function signUp({ email, password, displayName, homeState = 'Lagos', outfit = 'explorer', gender = 'female', bio = '' }) {
    const client = await getClient();
    if (!client) return { error: 'Offline — cannot reach Supabase.' };
    const { data, error } = await client.auth.signUp({ email, password });
    if (error) return { error: error.message };
    user = data.user;
    if (!user) return { error: 'Check your email to confirm signup, then sign in.' };
    const cleanName = String(displayName || email.split('@')[0]).trim().slice(0, 24) || 'Naija Explorer';
    const username = `${cleanName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14) || 'naija'}_${Math.floor(100 + Math.random() * 899)}`;
    const row = {
      id: user.id,
      username,
      display_name: cleanName,
      friend_code: makeFriendCode(),
      home_state: homeState,
      outfit,
      gender: gender === 'male' ? 'male' : 'female',
      bio: bio || `Exploring from ${homeState}`
    };
    const { data: inserted, error: pErr } = await client
      .from('gwn_profiles')
      .upsert(row)
      .select()
      .single();
    if (pErr) return { error: pErr.message };
    profile = inserted;
    await loadFriends();
    await joinRoom(roomCode);
    onRemoteChange?.();
    return { profile };
  }

  async function signIn({ email, password }) {
    const client = await getClient();
    if (!client) return { error: 'Offline — cannot reach Supabase.' };
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) return { error: error.message };
    user = data.user;
    await loadMyProfile();
    await loadFriends();
    await joinRoom(roomCode);
    onRemoteChange?.();
    return { profile };
  }

  async function signOut() {
    const client = await getClient();
    if (client) await client.auth.signOut();
    user = null;
    profile = null;
    friends = [];
    onRemoteChange?.();
  }

  async function updateProfile(patch) {
    const client = await getClient();
    if (!client || !user) return { error: 'Sign in first to save profile.' };
    const { data, error } = await client
      .from('gwn_profiles')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', user.id)
      .select()
      .single();
    if (error) return { error: error.message };
    profile = data;
    onRemoteChange?.();
    return { profile };
  }

  async function addFriendByCode(codeOrUsername) {
    const client = await getClient();
    if (!client || !user) return { error: 'Sign in first to add friends.' };
    const q = String(codeOrUsername || '').trim();
    if (!q) return { error: 'Enter a friend code (e.g. NG-4821) or username.' };
    const { data: target } = await client
      .from('gwn_profiles')
      .select('id, display_name, friend_code')
      .or(`friend_code.ilike.${q},username.ilike.${q}`)
      .maybeSingle();
    if (!target) return { error: `No player found matching "${q}".` };
    if (target.id === user.id) return { error: 'That is your own friend code!' };
    const { error } = await client
      .from('gwn_friendships')
      .upsert({ requester_id: user.id, addressee_id: target.id, status: 'accepted' });
    if (error) return { error: error.message };
    await loadFriends();
    return { added: target };
  }

  const EMOTES = ['wave', 'dance', 'cheer', 'point', 'sit'];
  function sendEmote(emote) {
    const clean = String(emote || '').trim().toLowerCase().slice(0, 16);
    if (!EMOTES.includes(clean)) return { error: 'Emote must be one of: ' + EMOTES.join(', ') };
    if (channel) channel.send({ type: 'broadcast', event: 'emote', payload: { id: user?.id || guestId, name: profile?.display_name || 'Naija Guest', emote: clean, at: Date.now() } }).catch(() => {});
    sendChatMessage(clean, clean);
    return { emote: clean };
  }
  async function sendChatMessage(body, emote = null) {
    const clean = String(body || '').trim().slice(0, 240);
    if (!clean) return;
    const msg = {
      sender_id: user?.id || guestId,
      sender_name: profile?.display_name || 'Naija Guest',
      body: clean,
      emote,
      room_code: roomCode,
      created_at: new Date().toISOString()
    };
    messages.push(msg);
    if (messages.length > 40) messages.shift();
    onChatMessage?.(msg, messages);
    if (channel) {
      channel.send({ type: 'broadcast', event: 'chat', payload: msg }).catch(() => {});
    }
    const client = await getClient();
    if (client && user) {
      client.from('gwn_messages').insert({
        room_code: roomCode,
        sender_id: user.id,
        sender_name: msg.sender_name,
        body: clean,
        emote
      }).then(() => {});
    }
  }

  let bcastTimer = 0;
  let lastBcastWallMs = 0;
  let dbGpsTimer = 0;

  function update(dt, playerPos, playerYaw, gpsInfo, outfitId = 'explorer', aerialInfo = null) {
    if (typeof window !== 'undefined' && window.__gw?.isRafPaused?.()) return;
    // Smoothly interpolate remote 3D friend avatars
    const now = performance.now();
    for (const [id, p] of peers) {
      if (now - p.lastSeen > 18000) {
        removePeer(id);
        continue;
      }
      const prevX = p.mesh.position.x;
      const prevZ = p.mesh.position.z;
      p.mesh.position.lerp(p.targetPos, Math.min(1, dt * 8));
      p.mesh.rotation.y += (p.targetYaw - p.mesh.rotation.y) * Math.min(1, dt * 8);
      if (p.actor && dt > 0) {
        const spd = Math.hypot(p.mesh.position.x - prevX, p.mesh.position.z - prevZ) / Math.max(0.001, dt);
        p.actor.setLocomotion(spd > 3.2 ? 'Run' : (spd > 0.35 ? 'Walk' : 'Idle'), 1.0);
        p.actor.mixer.update(Math.min(dt, 0.05));
      }
    }

    bcastTimer += dt;
    if (bcastTimer >= 0.12 && now - lastBcastWallMs >= 120 && channel && playerPos) {
      bcastTimer = 0;
      lastBcastWallMs = now;
      channel.send({
        type: 'broadcast',
        event: 'pos',
        payload: {
          id: user?.id || guestId,
          display_name: profile?.display_name || 'Naija Guest',
          home_state: profile?.home_state || 'Lagos',
          outfit: profile?.outfit || outfitId,
          activity: presenceActivityFor(playerPos, gpsInfo, aerialInfo || null),
          x: Number(playerPos.x.toFixed(2)),
          y: Number(playerPos.y.toFixed(2)),
          z: Number(playerPos.z.toFixed(2)),
          yaw: Number((playerYaw || 0).toFixed(2)),
          lat: gpsInfo?.lat ?? null,
          lng: gpsInfo?.lng ?? null
        }
      }).catch(() => {});
    }

    // Periodically save last GPS to Supabase profile (every 20s when signed in)
    dbGpsTimer += dt;
    if (dbGpsTimer >= 20 && user && gpsInfo && Number.isFinite(gpsInfo.lat)) {
      dbGpsTimer = 0;
      updateProfile({
        last_lat: Number(gpsInfo.lat.toFixed(5)),
        last_lng: Number(gpsInfo.lng.toFixed(5)),
        last_place: gpsInfo.place || profile?.home_state || 'Nigeria'
      }).catch(() => {});
    }
  }

  // Kick off session restore lazily on first live gameplay frame (non-blocking)
  waitUntilGameplayLive().then(() => initSession());

  return {
    PUBLIC_ROOMS,
    get user() { return user; },
    get profile() { return profile; },
    get roomCode() { return roomCode; },
    get friends() { return friends; },
    get messages() { return messages; },
    get onlinePeers() { return [...peers.values()].map((p) => p.meta); },
    signUp,
    signIn,
    signOut,
    updateProfile,
    addFriendByCode,
    loadFriends,
    joinRoom,
    sendChatMessage,
    sendEmote,
    EMOTES,
    update
  };
}
