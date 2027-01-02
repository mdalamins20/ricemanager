import React, { useEffect, useState, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { db } from '../firebase';
import { Download, Loader2, AlertCircle, ArrowLeft, FileText } from 'lucide-react';

export const ViewReport: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const reportId = searchParams.get('id');
  const [base64Data, setBase64Data] = useState<string | null>(null);
  const [metadata, setMetadata] = useState<{ memberName?: string; month?: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!reportId) {
      setError('Invalid report link.');
      setLoading(false);
      return;
    }

    const fetchReport = async () => {
      try {
        const doc = await db.collection('shared_reports').doc(reportId).get();
        if (doc.exists) {
          const data = doc.data();
          setBase64Data(data?.pdfBase64 || null);
          setMetadata({ memberName: data?.memberName, month: data?.month });
        } else {
          setError('Report not found or has expired.');
        }
      } catch (err) {
        console.error(err);
        setError('Failed to load report. Check your connection.');
      } finally {
        setLoading(false);
      }
    };

    fetchReport();
  }, [reportId]);

  const handleDownload = useCallback(() => {
    if (!base64Data) return;
    const link = document.createElement('a');
    link.href = `data:application/pdf;base64,${base64Data}`;
    link.download = `Khabarly_Report_${metadata?.memberName || 'Statement'}_${metadata?.month || ''}.pdf`;
    link.click();
  }, [base64Data, metadata]);

  useEffect(() => {
    if (base64Data && metadata) {
      handleDownload();
    }
  }, [base64Data, metadata, handleDownload]);

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center gap-3">
        <Loader2 className="h-8 w-8 text-indigo-600 dark:text-indigo-400 animate-spin" />
        <p className="text-slate-500 dark:text-slate-400 text-xs font-medium">
          Loading statement...
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center">
        <div className="surface-card rounded-2xl p-8 max-w-sm w-full space-y-4">
          <div className="h-12 w-12 rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200/70 dark:border-rose-500/25 flex items-center justify-center mx-auto text-rose-600 dark:text-rose-400">
            <AlertCircle className="h-6 w-6" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Report Unavailable
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/reports')}
            className="w-full h-10 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors active:scale-95"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Monthly Report
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-5 animate-in fade-in duration-300">
      <div className="surface-card rounded-2xl p-6 sm:p-8 text-center">
        <div className="flex flex-col items-center gap-4 max-w-md mx-auto">
          <div className="h-12 w-12 rounded-2xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/25 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
            <FileText className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Statement Ready
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              {metadata?.memberName}&apos;s PDF statement for{' '}
              <strong className="text-slate-800 dark:text-slate-200">{metadata?.month}</strong> has
              started downloading.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 w-full pt-2">
            <button
              type="button"
              onClick={handleDownload}
              className="flex-1 h-10 px-5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors active:scale-95"
            >
              <Download className="h-4 w-4" />
              Download PDF
            </button>
            <button
              type="button"
              onClick={() => navigate('/reports')}
              className="h-10 px-4 bg-slate-100 dark:bg-[#0d1017] hover:bg-slate-200/70 dark:hover:bg-[#1e2433] border border-slate-200 dark:border-[#232a38] text-slate-700 dark:text-slate-200 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Reports
            </button>
          </div>
        </div>
      </div>

      <div className="hidden md:block surface-card rounded-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200/80 dark:border-[#232a38] flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            Document Preview
          </span>
          <span className="text-xs text-slate-400">{metadata?.month}</span>
        </div>
        <iframe
          src={`data:application/pdf;base64,${base64Data}#toolbar=0`}
          className="w-full h-[640px] bg-slate-50 dark:bg-[#0d1017]"
          title="Report Preview"
        />
      </div>
    </div>
  );
};
