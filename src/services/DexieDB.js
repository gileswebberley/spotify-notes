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

//I want to add a rating system for tracks but I was about to add it to the note functionality and thought "no, rating is a system of it's own"
//We'll consider a zero rating as un-rated so if the setRating is called with a 0 value we'll delete the entry I think. Rather than rewrite all of this functionality I'm going to create a factory that produces named exports based on the store name by using the db.table(tableName) in place of any references to db.notes etc...wish me luck

//storeName = 'notes' or 'ratings'
//valueName = 'content' or 'rating'
function createTrackStoreFunctions(storeName, valueName) {
  //because the stores are set up (with the db.version(2).stores({})) we can safely just get the table refererence once at the top level
  const table = db.table(storeName);

  const getAllByUserId = async (userId) => {
    // const table = db.table(storeName);
    return db
      .transaction('r', table, async () => {
        const items = await table.where('userId').equals(userId).toArray();
        return items ?? [];
      })
      .catch((e) => {
        console.error(`Failed to get ${storeName} by userId ${userId}:`, e);
        throw e;
      });
  };

  const getUserItemForTrack = async (userId, trackId) => {
    // const table = db.table(storeName);
    return db
      .transaction('r', table, async () => {
        const item = await table.where({ userId, trackId }).first();
        return item ?? null;
      })
      .catch((e) => {
        console.error(`Failed to get ${storeName} for track id ${trackId}:`, e);
        throw e;
      });
  };

  const deleteItemForTrack = async (userId, trackId) => {
    // const table = db.table(storeName);
    return db
      .transaction('rw', table, async () => {
        const item = await getUserItemForTrack(userId, trackId);
        if (item) {
          await table.delete(item.id);
          return true;
        } else {
          return false;
        }
      })
      .catch((e) => {
        console.error(
          `Failed to delete ${storeName} for track id ${trackId} and user id ${userId}:`,
          e,
        );
        throw e;
      });
  };

  const deleteAllItemsForUser = async (userId) => {
    // const table = db.table(storeName);
    return db
      .transaction('rw', table, async () => {
        const numDeleted = await table.where('userId').equals(userId).delete();
        return numDeleted;
      })
      .catch((e) => {
        console.error(
          `Failed to delete all ${storeName} for user id ${userId}:`,
          e,
        );
        throw e;
      });
  };

  const saveItemForTrack = async (userId, trackId, value) => {
    // const table = db.table(storeName);
    return db
      .transaction('rw', table, async () => {
        const existingItem = await getUserItemForTrack(userId, trackId);
        if (existingItem) {
          console.log('UPDATING EXISTING ITEM');
          existingItem[valueName] = value;
          existingItem.updatedAt = new Date();
          await table.put(existingItem);
          return existingItem;
        } else {
          console.log('CREATING NEW ITEM');
          const newItem = {
            userId,
            trackId,
            [valueName]: value,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          const id = await table.add(newItem);
          newItem.id = id;
          return newItem;
        }
      })
      .catch((e) => {
        console.error(
          `Failed to save ${storeName} for track id ${trackId} and user id ${userId}:`,
          e,
        );
        throw e;
      });
  };

  //return all of the factory methods so they can be named as logical named exports
  return {
    getAllByUserId,
    getUserItemForTrack,
    deleteItemForTrack,
    deleteAllItemsForUser,
    saveItemForTrack,
  };
}

//export the Notes functions
export const {
  getAllByUserId: getNotesByUserId,
  getUserItemForTrack: getUserNoteForTrack,
  deleteItemForTrack: deleteNoteForTrack,
  deleteAllItemsForUser: deleteAllNotesForUser,
  saveItemForTrack: saveNoteForTrack,
} = createTrackStoreFunctions('notes', 'content');

//and the new Ratings functions
export const {
  getAllByUserId: getRatingsByUserId,
  getUserItemForTrack: getUserRatingForTrack,
  deleteItemForTrack: deleteRatingForTrack,
  deleteAllItemsForUser: deleteAllRatingsForUser,
  saveItemForTrack: saveRatingForTrack,
} = createTrackStoreFunctions('ratings', 'rating');

export default db;
