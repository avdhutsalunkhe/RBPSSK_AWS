import React from 'react';
import { Link } from 'react-router-dom';
import { Compass, ArrowLeft } from 'lucide-react';
import { Button } from '../../components/common/Button';

export function NotFoundPage() {
  return (
    <div className="min-h-screen bg-surface-50 flex flex-col items-center justify-center p-6 text-center">
      <div className="w-16 h-16 rounded-2xl bg-surface-100 text-surface-500 flex items-center justify-center mb-4 shadow-soft">
        <Compass className="w-8 h-8" />
      </div>
      <h1 className="text-3xl font-extrabold text-surface-900 tracking-tight">404 — Page Not Found</h1>
      <p className="mt-2 text-sm text-surface-500 max-w-md">
        The application path or route you requested does not exist or has been moved.
      </p>

      <div className="mt-6">
        <Link to="/dashboard">
          <Button icon={ArrowLeft}>Back to Workspace</Button>
        </Link>
      </div>
    </div>
  );
}
