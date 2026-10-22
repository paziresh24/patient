/**
 * UserProfilePage – dedicated URL for viewing any user's profile (/profile/:remoteId)
 */

import { useParams, Navigate } from "react-router-dom";
import { useCurrentUser } from "../context/CurrentUserContext";
import UserProfileCard from "./UserProfileCard";
import "./ProfilePage.css";

export default function UserProfilePage() {
  const { remoteId } = useParams();
  const { remoteId: currentUserRemoteId } = useCurrentUser();
  const userId = remoteId != null ? Number(remoteId) : NaN;

  if (!remoteId || !Number.isFinite(userId) || userId <= 0) {
    return <Navigate to="/chats" replace />;
  }

  return (
    <UserProfileCard
      userId={userId}
      layout="page"
      currentUserRemoteId={currentUserRemoteId}
    />
  );
}
