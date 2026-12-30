'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Plus, Ticket, Mail, User } from 'lucide-react';
import Link from 'next/link';

export default function NewActionDropdown({ onSelectAction }) {
    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = useRef(null);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleSelect = (actionType) => {
        setIsOpen(false);
        if (onSelectAction) {
            onSelectAction(actionType);
        }
    };

    return (
        <div className='relative inline-block text-left' ref={dropdownRef}>
            {/* Botón principal "+ Nuevo" */}
            <button
                type='button'
                onClick={() => setIsOpen(!isOpen)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md shadow-sm hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors">
                <Plus className='w-4 h-4 text-slate-500'/>
                <span>Nuevo</span>
                <svg
                    className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                    fill='none'
                    stroke='currentColor'
                    viewBox='0 0 24 24'>
                    <path strokeLinecap='round' strokeLinejoin='round' strokeWidth='2' d='M19 9l-7 7-7-7'></path>
                </svg>
            </button>

            {/* Menú Flotante */}
            {isOpen && (
                <div className='absolute right-0 z-50 mt-1 w-48 rounded-lg bg-white shadow-lg ring-1 ring-black ring-opacity-5 border border-slate-100 py-1 focus:outline-none transition-all'>
                    <Link 
                        href={`/tickets/nuevo`}
                        className='flex items-center w-full px-4 py-2 text-sm text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors gap-3'>
                        <Ticket className='w-4 h-4 text-slate-500'/>
                        <span>Ticket</span>
                    </Link>

                    <Link
                        href={`/tickets/compose-email`}
                        className='flex items-center w-full px-4 py-2 text-sm text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors gap-3'>
                        <Mail className='w-4 h-4 text-slate-500'/>
                        <span>Correo electrónico</span>
                    </Link>
                </div>
            )}
        </div>
    );
}