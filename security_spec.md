# National Day Quest Security Specification

## Data Invariants
1. A post must be associated with an existing holiday.
2. Only the owner of a profile can update their hobbies and location.
3. Admins can update any content status (posts, accounts).
4. Users cannot change their own roles to 'admin'.
5. Timestamps must be server-validated.

## The Dirty Dozen Payloads (Rejection Targets)
1. **Identity Spoofing**: User A trying to update User B's profile.
2. **Privilege Escalation**: User A setting `role: 'admin'` on their own profile.
3. **Orphaned Post**: Creating a post with a `holidayId` that doesn't exist.
4. **Shadow Field**: Adding `isVerified: true` to a user profile or post.
5. **PII Breach**: Unauthenticated user trying to read user emails.
6. **Toxic Content**: Injecting a 1MB string into a post caption.
7. **Timestamp Fraud**: Client providing a manual `createdAt` far in the future.
8. **ID Poisoning**: Using a 2KB string as a `postId`.
9. **State Shortcutting**: Skipping 'published' status for posts (though here status is fixed, but terminal state locking applies to flagged).
10. **Query Scraping**: Authenticated user trying to list all users without filters.
11. **Negative Likes**: Updating a post to have `-100` likes.
12. **Unverified Auth**: Accessing write operations with an unverified email.

## Test Runner Plan
- Verify `allow create` on `/users` fails if `role == 'admin'`.
- Verify `allow update` on `/posts` fails if any field other than `likes` or `status` (for admins) is changed by a non-owner.
- Verify `allow list` on `/users` is restricted.
