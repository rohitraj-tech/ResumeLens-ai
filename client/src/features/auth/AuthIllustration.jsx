import { FileText, ScanSearch, ShieldCheck, Sparkles } from 'lucide-react';

export function AuthIllustration() {
  return (
    <div className="auth-art" aria-hidden="true">
      <div className="auth-art-orbit auth-art-orbit-one" />
      <div className="auth-art-orbit auth-art-orbit-two" />
      <div className="auth-art-document">
        <div className="auth-art-top">
          <FileText size={17} />
          <span>DOCUMENT / 01</span>
          <span>•••</span>
        </div>
        <div className="auth-art-avatar" />
        <div className="auth-art-line wide" />
        <div className="auth-art-line short" />
        <div className="auth-art-divider" />
        <span className="auth-art-label">EXPERIENCE</span>
        <div className="auth-art-line wide" />
        <div className="auth-art-highlight" />
        <div className="auth-art-line medium" />
        <span className="auth-art-label">SKILLS</span>
        <div className="auth-art-tags">
          <i />
          <i />
          <i />
        </div>
      </div>
      <div className="auth-art-badge auth-art-scan">
        <ScanSearch size={19} />
        <span>
          Evidence
          <br />
          <strong>in context</strong>
        </span>
      </div>
      <div className="auth-art-badge auth-art-check">
        <ShieldCheck size={18} />
        <span>
          Thoughtful
          <br />
          <strong>by design</strong>
        </span>
      </div>
      <Sparkles className="auth-art-sparkle" size={22} />
    </div>
  );
}
