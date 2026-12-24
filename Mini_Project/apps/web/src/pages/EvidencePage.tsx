// apps/web/src/pages/EvidencePage.tsx — the community evidence feed with its upload form.
import PostStream from '../feed/PostStream.tsx';
import StoriesStrip from '../feed/StoriesStrip.tsx';
import { useFeed } from '../feed/useFeed.ts';
import { useSession } from '../session/SessionContext.tsx';
import EvidenceUploadForm from '../upload/EvidenceUploadForm.tsx';
import { usePendingEvidence, withoutPublished } from '../upload/usePendingEvidence.ts';
import ui from '../Ui.module.css';

export default function EvidencePage() {
  const { user, canSignIn, openSignIn } = useSession();
  const feed = useFeed();
  const pending = usePendingEvidence(user, feed.addPost);
  return (
    <div className={ui.page}>
      <h1>#JusticeForHimassTanVuu</h1>
      <StoriesStrip posts={feed.posts} />
      <EvidenceUploadForm user={user} canSignIn={canSignIn} onSignIn={openSignIn} onPublish={pending.publish} message={pending.message} />
      <PostStream
        status={feed.status}
        posts={feed.posts}
        error={feed.error}
        retry={feed.retry}
        pending={withoutPublished(pending.items, feed.posts)}
        onRetryUpload={pending.retry}
        onCancelUpload={pending.cancel}
        onDismissUpload={pending.dismiss}
      />
    </div>
  );
}
