const sections = [
  {
    title: "Your draft",
    body: (
      <p>
        When you’re signed in, we save your book choices, edits and cover in My books. Creation
        history keeps the details used for AI requests and the resulting title suggestions, stories,
        portraits, covers and illustrations, including earlier versions. Guests can keep a draft in
        this tab until it closes, space permitting. Unsaved reference photos and their notes
        disappear when you leave or refresh.
      </p>
    ),
  },
  {
    title: "My characters",
    body: (
      <p>
        When you save a character, we keep their name, details and reference photos in your account
        for future books. You can turn off saving new characters in the wizard. If you start as a
        guest, we can save the draft’s characters when you sign in or sign up. Only photos still
        open in the wizard can be added. Edit details changes the text only. Delete a character to
        remove their saved photos and portrait. Existing books keep their own copies.
      </p>
    ),
  },
  {
    title: "AI requests",
    body: (
      <p>
        When you add a character in My characters with photos or a description of their appearance,
        we send the character’s name, details and references to OpenAI to draw a portrait. Choosing
        to paint portraits in the book wizard sends the same information to OpenAI. You can also
        save characters in the wizard without requesting portraits. Requesting a replacement uses
        those saved details again. When you request an AI title, cover or story, StoryBloom sends
        the book details to OpenAI. Character and story photos are included in cover and
        illustration requests, including edits that need a reference. Text requests use written
        notes and photo labels only. After we illustrate a book, we send small copies of the cover
        and illustrations with the story text, character names and illustration notes to OpenAI to
        check how well they fit together. You can find the review in your creation history.
      </p>
    ),
  },
  {
    title: "Photo choices",
    body: (
      <p>
        Only add photos you have permission to use. You can remove a photo and use a description
        before generating. Sample art makes no AI request.
      </p>
    ),
  },
  {
    title: "Hardcover preview",
    body: (
      <p>
        Delivery estimates use sample destinations and book specifications. If you choose to check
        print files, we save the illustrated cover and interior PDFs and share their download links
        with Lulu’s test service to check the print format.
      </p>
    ),
  },
  {
    title: "Checkout",
    body: (
      <p>
        When you continue to payment, we save your book details and reference photos to your account
        so you can finish the book. Stripe handles payment.
      </p>
    ),
  },
];
export function BookPrivacy({ headings = false }: { headings?: boolean }) {
  return (
    <>
      {sections.map(({ title, body }) =>
        headings ? (
          <section key={title}>
            <h2>{title}</h2>
            {body}
          </section>
        ) : (
          <div key={title}>{body}</div>
        ),
      )}
    </>
  );
}
