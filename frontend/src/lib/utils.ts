import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export const NOTE_COLORS = [
  { name: 'Default', value: '#ffffff', darkValue: '#1e293b' },
  { name: 'Yellow', value: '#fff9c4', darkValue: '#3d3800' },
  { name: 'Green', value: '#c8e6c9', darkValue: '#1b3d1c' },
  { name: 'Blue', value: '#bbdefb', darkValue: '#0d2f4f' },
  { name: 'Purple', value: '#e1bee7', darkValue: '#3d1f47' },
  { name: 'Red', value: '#ffcdd2', darkValue: '#4a1f1f' },
  { name: 'Orange', value: '#ffe0b2', darkValue: '#4a2f00' },
  { name: 'Teal', value: '#b2dfdb', darkValue: '#0d3d3d' },
  { name: 'Gray', value: '#cfd8dc', darkValue: '#2d3748' },
]
