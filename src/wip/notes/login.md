---
title: 'How register, log in and log out work'
---
### Words used here

1. **User:** anybody who has an account and can log in. One user can be more than one of these:
   - **Customer:** has a cart, orders and reviews
   - **Staff:** adds and edits components, logs restocks
   - **Educator:** writes tutorials (not built yet)
2. **Visitor:** anybody who is not logged in.
3. **Hash:** a scrambled copy that can’t be turned back into the original.
4. **Cookie:** a small text the browser keeps and sends with every page it opens.
5. **Session:** one login in one browser. It lasts 7 days.

### What each action does

1. **Register** `register.astro`
   - A visitor becomes a user, always as a customer.
   - Only a hash of the password is saved.
   - The new user is logged in right away.
   - A taken username or email is refused.

   * <i class="add">adds</i> `users` `customer` `user_session`

2. **Log in** `login.astro`
   - The user gives an email or username, and a password.
   - A new session starts. Its random code goes in the cookie, and only the code’s hash in the database.
   - Expired sessions, and this browser’s old one, are deleted.

   * <i>reads</i> `users`
   * <i class="del">deletes</i> `user_session`
   * <i class="add">adds</i> `user_session`

3. **Log out** `logout.ts`
   - This browser’s session is deleted, so its cookie stops working.
   - Sessions in other browsers go on.

   * <i class="del">deletes</i> `user_session`

4. **Open any page** `middleware.ts`
   - The cookie leads to the session, and the session to the user.
   - The page then knows their name, their subtypes and how many items are in their cart.

   * <i>reads</i> `user_session` `users` `customer` `staff` `cart` `cart_item`

### After pulling the code

1. Run `npm run db:reset`. It wipes the local database and builds it again.
2. Log in with a sample account from the README.

### Before the site goes online

- Set a new `DEMO_PASSWORD` and reset the database. The sample password is public.
- Remove the “Dev mode” box from the register page. It turns off the password length rule.
- Add a limit on wrong password guesses.

### Not in the ER diagram

- `user_session`: the whole table
- `users.username`: one column

### Not built yet

- “Forgot password”
- A page to make a user staff. Until then, add a `staff` row by hand.
