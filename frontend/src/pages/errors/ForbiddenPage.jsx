import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { Button } from '../../components/common/Button';

export function ForbiddenPage() {
  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center">
      <div className="w-16 h-16 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mb-4 shadow-soft">
        <ShieldAlert className="w-8 h-8" />
      </div>
      <h1 className="text-2xl sm:text-3xl font-extrabold text-surface-900 tracking-tight">
        403 — Access Restricted
      </h1>
      <p className="mt-2 text-sm text-surface-500 max-w-md">
        You do not have administrative permissions to view this resource. This incident is cryptographically recorded in the security audit trail.
      </p>

      <div className="mt-6 flex items-center gap-3">
        <Link to="/dashboard">
          <Button icon={ArrowLeft}>
            Return to My Portals
          </Button>
        </Link>
      </div>
    </div>
  );
}
