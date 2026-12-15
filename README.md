# VPNexues Organic Produce – B2B Website

A single-page website for VPNexues, a company that imports and exports organic fruits and vegetables for retail shoppers, wholesale and B2B buyers, and export customers worldwide.

Built with plain HTML, CSS and JavaScript. It uses no external libraries, no external APIs and no image files, so it opens directly in a browser with nothing to install.

## Features

- **Animated hero section** with a hand-drawn SVG farm scene (sun, hills, carrot, tomato, apple and leafy greens) and a smooth load-in animation
- **Product cards** with hover effects
- **Why Choose Us** section with four numbered highlights
- **B2B inquiry form** with an animated farmer character that:
  - follows the active field with its eyes
  - looks worried when a field has an error
  - smiles when the email is valid
  - shows a loading state while sending and a success state when done
- **Form validation** for required fields, email format and phone number, with clear error messages
- **Sticky header** with smooth scrolling to each section
- **Reduced-motion support** for visitors who prefer less animation

## Project Structure

| File | Purpose |
|------|---------|
| `index.html` | Page structure and content |
| `style.css` | Styling, layout and animations |
| `script.js` | Form validation, character behaviour and interactions |

## Run Locally

1. Clone the repository:
   ```
   git clone https://github.com/nivedhasadasivam/my_work-vpn.git
   ```
2. Open the folder in VS Code.
3. Double-click `index.html`, or open it with the Live Server extension.

## Current Status

- The inquiry form is a demo. No backend is connected yet, so submitting it only shows the success state on the page and does not send any message.
- The email, phone number and address in the contact section and footer are placeholders and need to be replaced with real company details.

## Planned Next Steps

- Add real contact details
- Connect the inquiry form to a service that delivers messages to an inbox
- Add scroll animations to the product cards

## Author

S. Nivedha
