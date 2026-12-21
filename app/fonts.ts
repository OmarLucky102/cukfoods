import localFont from "next/font/local";

export const nohemi = localFont({
  src: [
    {
      path: "../fonts/Nohemi-Light.ttf",
      weight: "300",
      style: "normal",
    },
    {
      path: "../fonts/Nohemi-Regular.ttf",
      weight: "400",
      style: "normal",
    },
    {
      path: "../fonts/Nohemi-Medium.ttf",
      weight: "500",
      style: "normal",
    },
    {
      path: "../fonts/Nohemi-Bold.ttf",
      weight: "700",
      style: "normal",
    },
  ],
  variable: "--font-nohemi",
  display: "swap",
});

export const alexandria = localFont({
  src: [
    {
      path: "../fonts/Alexandria-Light.ttf",
      weight: "300",
      style: "normal",
    },
    {
      path: "../fonts/Alexandria-Regular.ttf",
      weight: "400",
      style: "normal",
    },
    {
      path: "../fonts/Alexandria-Medium.ttf",
      weight: "500",
      style: "normal",
    },
    {
      path: "../fonts/Alexandria-Bold.ttf",
      weight: "700",
      style: "normal",
    },
  ],
  variable: "--font-alexandria",
  display: "swap",
});

export const rakkas = localFont({
  src: "../fonts/Rakkas-Regular.ttf",
  variable: "--font-rakkas",
  weight: "400",
  display: "swap",
});
