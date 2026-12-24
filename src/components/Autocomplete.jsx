'use client';
import { Fragment, useEffect, useId, useRef, useState } from 'react';

/* Text input with suggestions; arbitrary text is still allowed.
   getList() returns an array of strings. Typing "SMA " matches names with a word beginning
   with "sma". Multiple terms must match words in order; ties follow the provided list order. */

const splitIntoWords = text => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

function rankSuggestion(name, tokens) {
  // Lower scores rank first; null indicates no match.
  const nameWords = splitIntoWords(name);
  const matchedWordLengths = new Map();
  let score = 0;
  let startingWordIndex = 0;
  for (const token of tokens) {
    const wordIndex = nameWords.findIndex((word, currentIndex) => currentIndex >= startingWordIndex && word.startsWith(token));
    if (wordIndex < 0) return null;
    matchedWordLengths.set(wordIndex, token.length);
    score += wordIndex;
    startingWordIndex = wordIndex + 1;
  }
  return { score, matchedWordLengths };
}

function Marked({ name, matchedWordLengths }) {
  let wordIndex = -1;
  return name.split(/([A-Za-z0-9]+)/).map((segment, segmentIndex) => {
    if (segmentIndex % 2 === 0) return segment;
    wordIndex++;
    const matchedLength = matchedWordLengths.get(wordIndex);
    return matchedLength ? (
      <Fragment key={segmentIndex}>
        <mark>{segment.slice(0, matchedLength)}</mark>
        {segment.slice(matchedLength)}
      </Fragment>
    ) : (
      segment
    );
  });
}

export default function Autocomplete({ value, onChange, getList, max = 50, ...inputProps }) {
  const id = useId();
  const boxRef = useRef(null);
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const close = () => {
    setOpen(false);
    setActiveIndex(-1);
  };

  function search(searchValue) {
    const text = searchValue.trim();
    const tokens = splitIntoWords(text);
    if (!tokens.length) return [];
    const found = getList()
      .map((name, originalIndex) => [name, rankSuggestion(name, tokens), originalIndex])
      .filter(suggestion => suggestion[1])
      .sort((firstSuggestion, secondSuggestion) => firstSuggestion[1].score - secondSuggestion[1].score || firstSuggestion[2] - secondSuggestion[2])
      .slice(0, max);
    if (!found.length || (found.length === 1 && found[0][0].toLowerCase() === text.toLowerCase())) return [];
    return found;
  }

  function refresh(searchValue) {
    const found = search(searchValue);
    if (!found.length) return close();
    setItems(found);
    setOpen(true);
    setActiveIndex(-1);
    if (boxRef.current) boxRef.current.scrollTop = 0;
  }

  function pick(suggestionIndex) {
    if (!items[suggestionIndex]) return;
    onChange(items[suggestionIndex][0]);
    close();
  }

  useEffect(() => {
    if (activeIndex >= 0) boxRef.current?.children[activeIndex]?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  function onKeyDown(keyboardEvent) {
    if (keyboardEvent.key === 'ArrowDown' || keyboardEvent.key === 'ArrowUp') {
      const isMovingDown = keyboardEvent.key === 'ArrowDown';
      if (!open) {
        const suggestions = search(value);
        if (!suggestions.length) return;
        keyboardEvent.preventDefault();
        setItems(suggestions);
        setOpen(true);
        setActiveIndex(isMovingDown ? 0 : suggestions.length - 1);
        return;
      }
      if (!items.length) return;
      keyboardEvent.preventDefault();
      setActiveIndex(isMovingDown ? (activeIndex + 1) % items.length : activeIndex < 0 ? items.length - 1 : (activeIndex - 1 + items.length) % items.length);
    } else if (keyboardEvent.key === 'Enter' && open && activeIndex >= 0) {
      keyboardEvent.preventDefault();
      pick(activeIndex);
    } else if (keyboardEvent.key === 'Escape' && open) {
      keyboardEvent.preventDefault();
      keyboardEvent.stopPropagation(); // Close only the suggestion list, not the surrounding drawer.
      close();
    }
  }

  return (
    <>
      <input
        {...inputProps}
        value={value}
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-controls={id}
        aria-expanded={open}
        onChange={event => {
          onChange(event.target.value);
          refresh(event.target.value);
        }}
        onFocus={() => refresh(value)}
        onBlur={() => setTimeout(close, 120)}
        onKeyDown={onKeyDown}
      />
      {open && (
        <div className="ac" id={id} ref={boxRef} role="listbox" onMouseDown={event => event.preventDefault()}>
          {items.map(([name, match], suggestionIndex) => (
            <div key={name} role="option" aria-selected={suggestionIndex === activeIndex} onClick={() => pick(suggestionIndex)}>
              <Marked name={name} matchedWordLengths={match.matchedWordLengths} />
            </div>
          ))}
        </div>
      )}
    </>
  );
}
