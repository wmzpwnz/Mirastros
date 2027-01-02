/** @type {import('tailwindcss').Config} */
module.exports = {
    presets: [
        require('../../tailwind.preset.js'),
        require('../../packages/design-system/tailwind.preset.js'),
        require('nativewind/preset')
    ],
    content: ['./app/**/*.{js,jsx,ts,tsx}', './src/**/*.{js,jsx,ts,tsx}'],
    theme: {
        extend: {},
    },
    plugins: [],
};
