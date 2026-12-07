import { Text, TextField, ImageField, NextImage } from '@sitecore-jss/sitecore-jss-nextjs';
import VideoModal from 'ui/VideoModal';
import { buildVideoObjectJsonLd } from 'utils/videoSchema';

export interface MediaProps {
  thumbnail: ImageField;
  headline?: TextField;
  videoTitle?: TextField;
  videoDescription?: TextField;
  videoId?: TextField;
  withGradient?: boolean;
}

const fieldText = (field?: TextField): string | undefined => {
  const value = field?.value;
  return typeof value === 'string' ? value : undefined;
};

const Media = ({
  thumbnail,
  headline,
  videoTitle,
  videoDescription,
  videoId,
  withGradient,
}: MediaProps) => {
  const videoValue = typeof videoId?.value === 'string' ? videoId.value : '';
  const videoSchema = videoValue
    ? buildVideoObjectJsonLd({
        videoId: videoValue,
        name: fieldText(videoTitle) || fieldText(headline),
        description: fieldText(videoDescription),
        thumbnailUrl: thumbnail?.value?.src,
      })
    : null;

  return (
    <div className="relative overflow-hidden h-full w-full">
      {videoSchema && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: videoSchema }} />
      )}
      {thumbnail?.value?.src && (
        <>
          {withGradient && <span className="absolute inset-0 bg-gradient-to-t from-black-50 z-1" />}
          <NextImage field={thumbnail} className="absolute" objectFit="cover" fill={true} />
        </>
      )}
      <div className="absolute bottom-0 left-0 flex flex-col justify-end pl-5 pb-14 md:p-16 z-1">
        {Boolean(videoValue) && <VideoModal videoId={videoValue} />}
        {headline?.value && (
          <Text
            tag="div"
            className="headline-m md:headline-xl text-white-00 max-w-308 md:max-w-447"
            field={headline}
          />
        )}
      </div>
    </div>
  );
};

export default Media;
