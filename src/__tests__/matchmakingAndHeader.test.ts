import { formatCleanRoomHeader, selectBestJoinableRooms } from '@/domain/matchmaking';
import type { ActiveRoomSummary } from '@/types';

describe('Smart Matchmaking (Fullest Joinable Room First)', () => {
  const sampleRooms: ActiveRoomSummary[] = [
    {
      roomId: 'r-low',
      roomCode: 'AAA222',
      hostName: 'A',
      mode: 'quick',
      isWordlessSpy: false,
      entryFee: 5,
      playerCount: 2,
      maxPlayers: 6,
      phase: 'LOBBY',
    },
    {
      roomId: 'r-full',
      roomCode: 'BBB333',
      hostName: 'B',
      mode: 'quick',
      isWordlessSpy: false,
      entryFee: 5,
      playerCount: 6,
      maxPlayers: 6,
      phase: 'LOBBY',
    },
    {
      roomId: 'r-best',
      roomCode: 'CCC444',
      hostName: 'C',
      mode: 'quick',
      isWordlessSpy: false,
      entryFee: 5,
      playerCount: 5,
      maxPlayers: 6,
      phase: 'LOBBY',
    },
    {
      roomId: 'r-tie-b',
      roomCode: 'ZZZ999',
      hostName: 'Z',
      mode: 'quick',
      isWordlessSpy: false,
      entryFee: 5,
      playerCount: 4,
      maxPlayers: 6,
      phase: 'LOBBY',
    },
    {
      roomId: 'r-tie-a',
      roomCode: 'DDD555',
      hostName: 'D',
      mode: 'quick',
      isWordlessSpy: false,
      entryFee: 5,
      playerCount: 4,
      maxPlayers: 6,
      phase: 'LOBBY',
    },
    {
      roomId: 'r-active',
      roomCode: 'EEE666',
      hostName: 'E',
      mode: 'quick',
      isWordlessSpy: false,
      entryFee: 5,
      playerCount: 5,
      maxPlayers: 6,
      phase: 'DISCUSSION',
    },
    {
      roomId: 'r-wordless',
      roomCode: 'FFF777',
      hostName: 'F',
      mode: 'quick',
      isWordlessSpy: true,
      entryFee: 5,
      playerCount: 5,
      maxPlayers: 6,
      phase: 'LOBBY',
    },
    {
      roomId: 'r-ranked',
      roomCode: 'GGG888',
      hostName: 'G',
      mode: 'ranked',
      isWordlessSpy: false,
      entryFee: 10,
      playerCount: 5,
      maxPlayers: 6,
      phase: 'LOBBY',
    },
  ];

  it('orders matching open LOBBY rooms by most players first and breaks ties deterministically', () => {
    const classicCandidates = selectBestJoinableRooms(sampleRooms, {
      mode: 'quick',
      isWordlessSpy: false,
      entryFee: 5,
    });
    expect(classicCandidates.map((r) => r.roomCode)).toEqual([
      'CCC444', // 5/6
      'DDD555', // 4/6 (tie-break before ZZZ999)
      'ZZZ999', // 4/6
      'AAA222', // 2/6
    ]);

    const wordlessCandidates = selectBestJoinableRooms(sampleRooms, {
      mode: 'quick',
      isWordlessSpy: true,
      entryFee: 5,
    });
    expect(wordlessCandidates.map((r) => r.roomCode)).toEqual(['FFF777']);

    const rankedCandidates = selectBestJoinableRooms(sampleRooms, {
      mode: 'ranked',
      isWordlessSpy: false,
      entryFee: 10,
    });
    expect(rankedCandidates.map((r) => r.roomCode)).toEqual(['GGG888']);

    const excluded = selectBestJoinableRooms(sampleRooms, {
      mode: 'quick',
      isWordlessSpy: false,
      entryFee: 5,
      excludeRoomId: 'r-best',
    });
    expect(excluded[0].roomCode).toBe('DDD555');
  });

  it('returns empty array when no matching open room exists so caller creates a new room', () => {
    const empty = selectBestJoinableRooms(sampleRooms, {
      mode: 'ranked',
      isWordlessSpy: true,
      entryFee: 10,
    });
    expect(empty).toEqual([]);
  });
});

describe('Clean Room ID Header Formatter', () => {
  it('formats room ID cleanly with zero round or currency suffix clutter', () => {
    expect(formatCleanRoomHeader('jxjnml')).toBe('Room ID: JXJNML');
    expect(formatCleanRoomHeader('  MROOM1  ')).toBe('Room ID: MROOM1');
    expect(formatCleanRoomHeader('JXJNML')).not.toContain('R1');
    expect(formatCleanRoomHeader('JXJNML')).not.toContain('10C');
  });
});
