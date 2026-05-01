import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class'],
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
  	extend: {
  		colors: {
  			// Figma Design Tokens - Colors
  			'surface-pure': 'var(--surface-pure)',
  			'surface-lv1': 'var(--surface-lv1)',
  			'text-primary': 'var(--text-primary)',
  			'text-secondary': 'var(--text-secondary)',
  			'text-tertiary': 'var(--text-tertiary)',
  			'text-white': 'var(--text-white)',
  			'stroke-secondary': 'var(--stroke-secondary)',
  			'blue-primary': {
  				100: 'var(--blue-primary-100)',
  				500: 'var(--blue-primary-500)',
  				700: 'var(--blue-primary-700)',
  			},
  			'orange': {
  				100: 'var(--orange-100)',
  			},
  			'neutral': {
  				300: 'var(--neutral-300)',
  			},
  			
  			// shadcn/ui compatibility (keep existing)
  			border: 'hsl(var(--border))',
  			input: 'hsl(var(--input))',
  			ring: 'hsl(var(--ring))',
  			background: 'hsl(var(--background))',
  			foreground: 'hsl(var(--foreground))',
  			primary: {
  				DEFAULT: 'hsl(var(--primary))',
  				foreground: 'hsl(var(--primary-foreground))'
  			},
  			secondary: {
  				DEFAULT: 'hsl(var(--secondary))',
  				foreground: 'hsl(var(--secondary-foreground))'
  			},
  			destructive: {
  				DEFAULT: 'hsl(var(--destructive))',
  				foreground: 'hsl(var(--destructive-foreground))'
  			},
  			muted: {
  				DEFAULT: 'hsl(var(--muted))',
  				foreground: 'hsl(var(--muted-foreground))'
  			},
  			accent: {
  				DEFAULT: 'hsl(var(--shadcn-accent))',
  				foreground: 'hsl(var(--shadcn-accent-foreground))'
  			},
  			popover: {
  				DEFAULT: 'hsl(var(--popover))',
  				foreground: 'hsl(var(--popover-foreground))'
  			},
  			card: {
  				DEFAULT: 'hsl(var(--card))',
  				foreground: 'hsl(var(--card-foreground))'
  			},
  			chart: {
  				'1': 'hsl(var(--chart-1))',
  				'2': 'hsl(var(--chart-2))',
  				'3': 'hsl(var(--chart-3))',
  				'4': 'hsl(var(--chart-4))',
  				'5': 'hsl(var(--chart-5))'
  			}
  		},
  		
  		// Figma Design Tokens - Spacing
  		spacing: {
  			'0': 'var(--spacing-0)',
  			'1': 'var(--spacing-1)',
  			'3': 'var(--spacing-3)',
  			'4': 'var(--spacing-4)',
  			'5': 'var(--spacing-5)',
  			'8': 'var(--spacing-8)',
  			'md': 'var(--spacing-md)',
  			'lg': 'var(--spacing-lg)',
  			'xl': 'var(--spacing-xl)',
  			'4xl': 'var(--spacing-4xl)',
  		},
  		
  		// Figma Design Tokens - Border Radius
  		borderRadius: {
  			'4': 'var(--radius-4)',
  			'8': 'var(--radius-8)',
  			'12': 'var(--radius-12)',
  			'16': 'var(--radius-16)',
  			'medium': 'var(--radius-medium)',
  			
  			// shadcn/ui compatibility
  			lg: 'var(--radius)',
  			md: 'calc(var(--radius) - 2px)',
  			sm: 'calc(var(--radius) - 4px)'
  		},
  		
  		// Figma Design Tokens - Typography
  		fontSize: {
  			'12': ['12px', { lineHeight: '16px', letterSpacing: '-0.072px' }],
  			'14': ['14px', { lineHeight: '20px', letterSpacing: '-0.084px' }],
  			'16': ['16px', { lineHeight: '24px', letterSpacing: '-0.176px' }],
  			'18': ['18px', { lineHeight: '24px', letterSpacing: '-0.198px' }],
  			'20': ['20px', { lineHeight: '28px', letterSpacing: '-0.22px' }],
  		},
  		
  		fontWeight: {
  			'regular': '400',
  			'medium': '500',
  			'semibold': '600',
  		}
  	}
  },
  plugins: [require('tailwindcss-animate')],
};

export default config;
