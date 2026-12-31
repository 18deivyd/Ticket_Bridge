'use client'

import Link from 'next/link';

export default function AuthFooter(){
    return(
        <footer className='py-6 text-center text-xs text-gray-600'>
            Software de Help desk de{' '}
            <span className='font-bold text-black'>
                Deivy Delgado
            </span>
        </footer>
    )
}