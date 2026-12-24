# AI_FAILURE_AUDIT.md — Lab 6 · Homework 1

| # | Where | What was wrong | How found | Fix |
| - | ----- | -------------- | --------- | --- |
| B1 | Deck slide 30 (`/media/sign`) | Signs only `timestamp` and `folder`, no `allowed_formats`: any signed upload may be any file type. | Compared with the signing rules of the Cloudinary documentation. | `allowed_formats` is signed; the browser sends the same value. |
| B2 | Deck slide 30 | The `folder` is shared by all users and not bound to the caller: one user's signature can write into another's space. | Reading the code against "who can use this signature". | The API picks `public_id = evidence/<uid>/<uuid>`; the posts route accepts only ids that belong to the caller (`ownsPublicId`). |
| B3 | Deck slide 30 | No size limit. Signed parameters cannot cap a file. | Documentation has no such parameter. | After the upload the API reads the real `bytes` and `format` from the Admin API and deletes a refused file. |
| B4 | `EvidenceUploadForm` | A double click handed the same file over twice. | Web test. | A `handedOver` ref. |
| B5 | `UploadResultSchema` | Required https; the local test double speaks http, so every end-to-end upload failed. | First Playwright run. | `https?`, because the real service is https and the double is local only. |
| B6 | Duplicate `publicId` | A second post for the same asset would have surfaced as a 500 (unmapped Mongo error). | Reading the error handler. | Unique index, error code 11000 mapped to 409. |
| B7 | Test data | Concurrent fake uploads reused one public id. | Failing web test. | A separate counter. |

## Not proven

- Real Cloudinary behaviour for a changed signed field and for an expired timestamp is not stated in the documentation; the double refuses both, the real service was not tried.
