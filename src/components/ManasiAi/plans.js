// The plans shown at the end of the roadmap. The prices match the
// Subscription page's plans in PlanPicker.jsx: when a price changes, change
// it in both places.

export const BUY_URL = "https://www.manascience.in/coming-soon";
export const HOME_URL = "https://www.manascience.in/";

// Picture and logo on the "You're One Step Away!" card
export const PLANS_IMAGE_URL =
  "https://res.cloudinary.com/dspwbbjyt/image/upload/v1796172626/Photo_fxd9sd.png";
export const PLANS_LOGO_URL =
  "https://res.cloudinary.com/dspwbbjyt/image/upload/v1796172708/Frame_216_mvwumd.svg";

// Seconds the "roadmap will be sent" screen shows before going home
export const FREE_ROADMAP_REDIRECT_SECONDS = 5;

export const PLANS = [
  {
    id: "starter",
    title: "Single Roadmap",
    subtitle: "A personalised therapy roadmap",
    price: "₹999",
    period: "Starter",
  },
  {
    id: "quarterly",
    title: "Quarterly Care",
    subtitle: "Structured support for families",
    price: "₹2,999",
    period: "Quarterly",
  },
  {
    id: "yearly",
    title: "Yearly Care",
    subtitle: "Guidance, resources and updates",
    price: "₹9,999",
    period: "Yearly",
  },
];

export const DEFAULT_PLAN_ID = "yearly";
