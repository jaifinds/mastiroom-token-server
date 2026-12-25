import { GAME_TIMERS } from '@/constants';
import { formatWordRevealText } from '@/domain/wordReveal';
import { MockGameEngineService, MockGameRoomService } from '@/services/mock';

describe('Centered Quick-Glance Word Reveal Popup', () => {
  it('uses a brief glance duration (3s)', () => {
    expect(GAME_TIMERS.wordRevealSeconds).toBe(3);
  });

  it('shows "Your word is <word>" identically for BOTH Civilians and the Spy in Who\'s the Spy', async () => {
    const roomService = new MockGameRoomService();
    const engine = new MockGameEngineService(roomService, () => 0.0);

    const room = await roomService.createRoom({
      mode: 'quick',
      isWordlessSpy: false,
      isPrivate: false,
      entryFee: 0,
      targetPlayerCount: 4,
      host: {
        id: 'p-local',
        playerTag: 'SPY-1001',
        displayName: 'Host',
        avatarId: 'av-sky',
        badgeId: 'bd-mic',
        rank: 'Gold',
        level: 1,
      },
    });
    await roomService.setPlayerReady(room.roomId, 'p-local', true);
    await engine.startCategoryVote(room.roomId);
    const revealed = await engine.castCategoryVote(room.roomId, 'p-local', 'food');
    expect(revealed.phase).toBe('WORD_REVEAL');

    const popups = room.players.map((p) => {
      const priv = engine.getPrivateState(room.roomId, p.id);
      expect(priv).not.toBeNull();
      expect('isSpy' in priv!).toBe(false);
      return formatWordRevealText(priv);
    });

    // Every player (including the Spy!) gets a real word and identical "Your word is <word>" framing
    for (const popup of popups) {
      expect(popup.isBlank).toBe(false);
      expect(popup.headline).toBe(`Your word is ${popup.wordDisplay}`);
      expect(popup.headline.toLowerCase()).not.toContain('spy');
      expect(popup.helperText.toLowerCase()).not.toContain('decoy');
      expect(popup.helperText.toLowerCase()).not.toContain('spy');
    }

    // Two distinct words exist (3 civilians + 1 spy with decoy word)
    expect(new Set(popups.map((p) => p.wordDisplay)).size).toBe(2);
  });

  it('shows BLANK (never a civilian word) to the Spy in Wordless Spy mode', async () => {
    const roomService = new MockGameRoomService();
    const engine = new MockGameEngineService(roomService, () => 0.0);

    const room = await roomService.createRoom({
      mode: 'quick',
      isWordlessSpy: true,
      isPrivate: false,
      entryFee: 0,
      targetPlayerCount: 4,
      host: {
        id: 'p-local',
        playerTag: 'SPY-1001',
        displayName: 'Host',
        avatarId: 'av-sky',
        badgeId: 'bd-mic',
        rank: 'Gold',
        level: 1,
      },
    });
    await roomService.setPlayerReady(room.roomId, 'p-local', true);
    await engine.startCategoryVote(room.roomId);
    await engine.castCategoryVote(room.roomId, 'p-local', 'food');

    const popups = room.players.map((p) =>
      formatWordRevealText(engine.getPrivateState(room.roomId, p.id)),
    );
    const blanks = popups.filter((p) => p.isBlank);
    const normals = popups.filter((p) => !p.isBlank);

    expect(blanks).toHaveLength(1);
    expect(blanks[0].wordDisplay).toBe('BLANK');
    expect(blanks[0].headline).toBe('No word assigned');

    const civilianWord = normals[0].wordDisplay;
    expect(blanks[0].headline).not.toContain(civilianWord);
    expect(blanks[0].helperText).not.toContain(civilianWord);
    expect(normals).toHaveLength(3);
    for (const n of normals) {
      expect(n.headline).toBe(`Your word is ${civilianWord}`);
    }
  });

  it('handles null privateState safely while assigning', () => {
    const loading = formatWordRevealText(null);
    expect(loading.isBlank).toBe(false);
    expect(loading.headline).toBe('Assigning your word...');
  });
});
