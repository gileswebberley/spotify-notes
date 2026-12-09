import Dexie from 'dexie';

const db = new Dexie('SpotifyNotesDB');

//I'm struggling to decide what the best primary key is, but for now I'll just use an auto-incrementing id as two users might want to save different notes about the same track. I really wanted to have seperate stores per user which held all of their notes but Dexie doesn't seem to support dynamic store names so I think this is the best compromise for now. Should I have playlistId as well? Probably not as notes are per track really and tracks can be in multiple playlists.
db.version(1).stores({
  notes: '++id, userId, trackId',
});

//I'm going to add a ratings system as well so for backwards compatibility I'll create a new version...I'm also going to add in the unique compound index so each track can only have one note/rating. If I index the rating as well then I could add sort-by-rating at a later date
//Note that by having userId as the first part of the compound index apparently it will still work for the queries that only use userId (none of them only use trackId so we don't have to worry about that for now). The &[] is for making unique compound indexes, if you want multiple then simply remove the & prefix
db.version(2).stores({
  notes: '++id, &[userId+trackId]',
  ratings: '++id, &[userId+trackId], rating',
});

export async function getNotesByUserId(userId) {
  return db
    .transaction('r', db.notes, async () => {
      const userNotes = await db.notes.where('userId').equals(userId).toArray();
      return userNotes ?? [];
    })
    .catch((e) => {
      console.error(`Failed to get notes by userId ${userId}:`, e);
      throw e;
    });
}

export async function getUserNoteForTrack(userId, trackId) {
  //this worked but I believe using a transaction does more work in the background like looking after aborting etc
  // try {
  //   const note = await db.notes.where({ userId, trackId }).first();
  //   console.table('Fetched note:', note);
  //   return note;
  // } catch (e) {
  //   console.error(`Failed to get note for track id ${trackId}:`, e);
  //   throw e;
  // }
  return db
    .transaction('r', db.notes, async () => {
      const note = await db.notes.where({ userId, trackId }).first();
      return note ?? null;
    })
    .catch((e) => {
      console.error(`Failed to get note for track id ${trackId}:`, e);
      throw e;
    });
}

export async function deleteNoteForTrack(userId, trackId) {
  return db
    .transaction('rw', db.notes, async () => {
      const note = await getUserNoteForTrack(userId, trackId);
      if (note) {
        await db.notes.delete(note.id);
        return true;
      } else {
        return false;
      }
    })
    .catch((e) => {
      console.error(
        `Failed to delete note for track id ${trackId} and user id ${userId}:`,
        e,
      );
      throw e;
    });
}

export async function deleteAllNotesForUser(userId) {
  return db
    .transaction('rw', db.notes, async () => {
      const numDeleted = await db.notes.where('userId').equals(userId).delete();
      return numDeleted;
    })
    .catch((e) => {
      console.error(`Failed to delete all notes for user id ${userId}:`, e);
      throw e;
    });
}

//rather than have a separate update and add function I'll just have one which does either depending on whether a note already exists for that userId and trackId
export async function saveNoteForTrack(userId, trackId, noteContent) {
  return db
    .transaction('rw', db.notes, async () => {
      const existingNote = await getUserNoteForTrack(userId, trackId);
      if (existingNote) {
        console.log('UPDATING EXISTING NOTE');
        existingNote.content = noteContent;
        existingNote.updatedAt = new Date();
        await db.notes.put(existingNote);
        return existingNote;
      } else {
        console.log('CREATING NEW NOTE');
        const newNote = {
          userId,
          trackId,
          content: noteContent,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        const id = await db.notes.add(newNote);
        newNote.id = id;
        return newNote;
      }
    })
    .catch((e) => {
      console.error(
        `Failed to save note for track id ${trackId} and user id ${userId}:`,
        e,
      );
      throw e;
    });
}

//I want to add a rating system for tracks but I was about to add it to the note functionality and thought "no, rating is a system of it's own"
//We'll consider a zero rating as un-rated so if the setRating is called with a 0 value we'll delete the entry I think.

export default db;
