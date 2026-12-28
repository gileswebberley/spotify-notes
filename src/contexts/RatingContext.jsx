import { createContext, useContext, useState } from 'react';
import { useUserContext } from './UserContext';
import { useLiveQuery } from 'dexie-react-hooks';
import { getUserRatingForTrack, saveRatingForTrack } from '../services/DexieDB';

const RatingContext = createContext(null);

function RatingContextProvider({ children, trackId }) {
  const { isLoadingUser, getUserId } = useUserContext();
  const [isAddingOrDeleting, setIsAddingOrDeleting] = useState(false);
  // const [showRating, setShowRating] = useState(true);
  // let userId = null;
  const currentUserId = !isLoadingUser ? getUserId() : null;
  //useLiveQuery is a hook provided by dexie-react-hooks which allows us to run a Dexie query and have the component re-render when the result changes
  const rating = useLiveQuery(async () => {
    if (currentUserId && trackId) {
      // const userId = getUserId();
      return await getRating(currentUserId, trackId);
    }
    return 0;
  }, [currentUserId, trackId]);

  //simply extracted to keep useLiveQuery cleaner
  async function getRating(userId, trackId) {
    try {
      // console.log('live query is calling getUserNoteForTrack....');
      const rating = await getUserRatingForTrack(userId, trackId);
      // console.table('Fetched rating in live query:', rating);
      return rating;
    } catch (e) {
      console.error(`Failed to get note for track id ${trackId}:`, e);
      throw e;
    }
  }

  async function handleSaveRating(rating) {
    setIsAddingOrDeleting(true);
    const userId = getUserId();
    try {
      const savedRating = await saveRatingForTrack(userId, trackId, rating);
      console.log('Rating saved:', savedRating);
      // return savedRating;
      //   setIsAddingOrDeleting(false);
    } catch (e) {
      console.error('Error saving Rating:', e);
      throw e;
    } finally {
      setIsAddingOrDeleting(false);
    }
  }

  return (
    <RatingContext.Provider
      value={{
        isAddingOrDeleting,
        setIsAddingOrDeleting,
        // setShowRating,
        // showRating,
        isLoadingUser,
        getUserId,
        rating,
        handleSaveRating,
      }}
    >
      {children}
    </RatingContext.Provider>
  );
}

function useRatingContext() {
  const context = useContext(RatingContext);
  if (!context) {
    throw new Error(
      'useRatingContext must be used within a RatingContextProvider',
    );
  }
  return context;
}

export { useRatingContext, RatingContextProvider };
